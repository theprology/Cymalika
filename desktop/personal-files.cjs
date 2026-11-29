const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { Workspace } = require("./core.cjs");
class PersonalFiles {
  constructor(storage, home = os.homedir()) {
    this.home = path.resolve(home);
    this.workspace = new Workspace(storage);
    this.ready = null;
  }
  async init() {
    if (!this.ready)
      this.ready = (async () => {
        await this.workspace.init();
        await this.workspace.select(this.home);
        this.home = this.workspace.root;
        this.workspace.fullComputer = true;
      })();
    await this.ready;
  }
  relative(value = "") {
    if (typeof value !== "string") throw Error("Use a file path.");
    if (value === "~") value = "";
    if (value.startsWith("~/")) value = value.slice(2);
    return value;
  }
  async directory(value = "") {
    await this.init();
    const relative = this.relative(value);
    const resolved = relative
      ? await this.workspace.resolve(relative)
      : this.home;
    if (!(await fs.stat(resolved)).isDirectory())
      throw Error("Choose a directory.");
    return resolved;
  }
  async inspect(operation, value = "") {
    await this.init();
    const relative = this.relative(value);
    if (operation === "read") {
      const result = await this.workspace.read(relative);
      return result;
    }
    if (operation !== "list") throw Error("Use list or read.");
    const folder = await this.directory(value);
    const entries = [];
    const children = await fs.readdir(folder, { withFileTypes: true });
    for (const child of children.sort((a, b) => a.name.localeCompare(b.name))) {
      const item = path.join(folder, child.name);
      try {
        await this.workspace.resolve(item);
      } catch {
        continue;
      }
      entries.push({
        path: item,
        name: child.name,
        kind: child.isDirectory() ? "folder" : "file",
      });
    }
    return {
      home: this.home,
      path: folder,
      entries,
      truncated: false,
    };
  }
  async prepare(args) {
    await this.init();
    return this.workspace.prepare(
      this.relative(args.path),
      args.content,
      args.expected_hash,
    );
  }
  cancel() {
    this.workspace.cancel();
  }
}
module.exports = { PersonalFiles };
