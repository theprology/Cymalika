const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} = require("node:worker_threads");
const threshold = 16384;
async function archive(root, text) {
  const data = Buffer.from(text, "utf8"),
    id = createHash("sha256").update(data).digest("hex");
  const dir = path.join(root, "history-results");
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  try {
    await fs.writeFile(path.join(dir, id + ".txt"), data, {
      flag: "wx",
      mode: 0o600,
    });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
  }
  return {
    archived_result: id,
    total_bytes: data.length,
    preview: [...text.slice(0, 4096)].slice(0, 1024).join(""),
    notice:
      "Full observation preserved on disk. Use read_tool_result with this archive_id and next_offset to read it in pages. This preview is not the complete result.",
  };
}
async function compact(root, state) {
  let changed = false;
  for (const chat of state.chats || [])
    for (const message of chat.messages || []) {
      if (
        message.role === "tool" &&
        typeof message.content === "string" &&
        Buffer.byteLength(message.content) > threshold
      ) {
        message.content = JSON.stringify(await archive(root, message.content));
        changed = true;
      }
    }
  return changed;
}
async function save(root, state) {
  await compact(root, state);
  await fs.mkdir(root, { recursive: true });
  const dest = path.join(root, "state.json"),
    tmp = dest + "." + randomUUID() + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(state), { mode: 0o600 });
  await fs.rename(tmp, dest);
  return true;
}
async function execute(root, operation, args) {
  if (operation === "archive") return archive(root, args.text);
  if (operation === "read") {
    if (!/^[a-f0-9]{64}$/.test(args.archive_id || ""))
      throw Error("Use a valid archived observation ID.");
    const file = await fs.open(
      path.join(root, "history-results", args.archive_id + ".txt"),
      "r",
    );
    try {
      const total = (await file.stat()).size,
        offset = Math.min(
          total,
          Math.max(0, Math.floor(Number(args.offset) || 0)),
        ),
        length = Math.max(
          1,
          Math.min(65536, Math.floor(Number(args.length) || 16384)),
        );
      const data = Buffer.alloc(length + 4),
        { bytesRead } = await file.read(data, 0, data.length, offset);
      let start = 0,
        end = Math.min(length, bytesRead);
      while (start < bytesRead && (data[start] & 0xc0) === 0x80) start++;
      if (end < bytesRead)
        while (end > start && (data[end] & 0xc0) === 0x80) end--;
      if (end <= start && start < bytesRead) {
        end = start + 1;
        while (end < bytesRead && (data[end] & 0xc0) === 0x80) end++;
      }
      const next = Math.min(total, offset + end);
      return {
        archive_id: args.archive_id,
        offset: offset + start,
        next_offset: next,
        total_bytes: total,
        eof: next >= total,
        text: data.subarray(start, Math.max(start, end)).toString("utf8"),
      };
    } finally {
      await file.close();
    }
  }
  if (operation === "save") return save(root, args);
  if (operation === "load") {
    const dest = path.join(root, "state.json");
    let raw;
    try {
      raw = await fs.readFile(dest, "utf8");
    } catch (e) {
      if (e.code === "ENOENT") return {};
      throw e;
    }
    const state = JSON.parse(raw);
    if (await compact(root, state)) {
      try {
        await fs.copyFile(
          dest,
          path.join(root, "state.pre-archive.json"),
          require("node:fs").constants.COPYFILE_EXCL,
        );
      } catch (e) {
        if (e.code !== "EEXIST") throw e;
      }
      await fs.chmod(path.join(root, "state.pre-archive.json"), 0o600);
      await save(root, state);
    }
    return state;
  }
  throw Error("Unknown history operation.");
}
class HistoryStore {
  constructor(root) {
    this.root = root;
    this.queue = Promise.resolve();
  }
  run(operation, args = {}) {
    const job = this.queue
      .catch(() => {})
      .then(
        () =>
          new Promise((resolve, reject) => {
            const worker = new Worker(__filename, {
              workerData: { root: this.root, operation, args },
            });
            worker.once("message", (m) =>
              m.error ? reject(Error(m.error)) : resolve(m.value),
            );
            worker.once("error", reject);
            worker.once("exit", (code) => {
              if (code) reject(Error("History worker exited: " + code));
            });
          }),
      );
    this.queue = job;
    return job;
  }
}
if (!isMainThread)
  execute(workerData.root, workerData.operation, workerData.args).then(
    (value) => parentPort.postMessage({ value }),
    (e) => parentPort.postMessage({ error: e.message }),
  );
module.exports = { HistoryStore };
