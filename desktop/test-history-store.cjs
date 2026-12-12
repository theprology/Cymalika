const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { HistoryStore } = require("./history-store.cjs");
(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "cymalika-history-"));
  try {
    const large = JSON.stringify({ matches: "code😀 café\n".repeat(40000) });
    const original = {
      settings: { model: "existing-model" },
      session: { chatId: "a" },
      projects: [{ path: "/my-project" }],
      chats: [
        {
          id: "a",
          display: [
            { role: "user", content: "Keep this chat" },
            { role: "assistant", content: "The actual answer" },
          ],
          messages: [
            { role: "user", content: "Keep my request" },
            { role: "tool", name: "search_project", content: large },
            { role: "tool", name: "search_project", content: large },
          ],
        },
      ],
    };
    const source = JSON.stringify(original);
    await fs.writeFile(path.join(root, "state.json"), source);
    const store = new HistoryStore(root),
      state = await store.run("load");
    assert.deepEqual(state.settings, original.settings);
    assert.deepEqual(state.projects, original.projects);
    assert.deepEqual(state.session, original.session);
    assert.deepEqual(state.chats[0].display, original.chats[0].display);
    assert.equal(
      await fs.readFile(path.join(root, "state.pre-archive.json"), "utf8"),
      source,
    );
    assert((await fs.stat(path.join(root, "state.json"))).size < 12000);
    const ref = JSON.parse(state.chats[0].messages[1].content);
    assert.equal(
      ref.archived_result,
      JSON.parse(state.chats[0].messages[2].content).archived_result,
    );
    assert.equal(
      (await fs.readdir(path.join(root, "history-results"))).length,
      1,
      "Identical observations share one archive",
    );
    let offset = 0,
      text = "";
    for (;;) {
      const page = await store.run("read", {
        archive_id: ref.archived_result,
        offset,
        length: 16383,
      });
      text += page.text;
      if (page.eof) break;
      assert(page.next_offset > offset);
      offset = page.next_offset;
    }
    assert.equal(
      text,
      large,
      "All original bytes remain retrievable in ordered pages",
    );
    const emoji = await store.run("archive", { text: "😀abc" });
    const tiny = await store.run("read", {
      archive_id: emoji.archived_result,
      length: 1,
    });
    assert.equal(tiny.text, "😀");
    assert.equal(tiny.next_offset, 4);
    await assert.rejects(
      store.run("read", { archive_id: "../../state.json" }),
      /valid/,
    );
    await Promise.all([
      store.run("save", { ...state, marker: 1 }),
      store.run("save", { ...state, marker: 2 }),
    ]);
    assert.equal((await store.run("load")).marker, 2, "Saves are serialized");
    await fs.writeFile(path.join(root, "state.json"), "{invalid");
    await assert.rejects(store.run("load"));
    assert.equal(
      await fs.readFile(path.join(root, "state.json"), "utf8"),
      "{invalid",
      "Invalid history is never replaced with an empty state",
    );
    console.log(
      "PASS: history migration preserves chats/settings/session and exact backup, deduplicates large tool results, pages full Unicode content, orders saves and preserves invalid files.",
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
