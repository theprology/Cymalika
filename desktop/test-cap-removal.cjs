const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { Workspace } = require("./core.cjs");
(async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "cymalika-cap-test-"));
  const root = path.join(base, "project");
  await fs.mkdir(root);
  const w = new Workspace(path.join(base, "state"));
  await w.init();
  await w.select(root);
  try {
    const content = "source line\n".repeat(150000);
    await fs.writeFile(path.join(root, "large.txt"), content);
    const before = await w.read("large.txt");
    assert.equal(before.content, content);
    const edit = await w.prepare(
      "large.txt",
      content + "edited\n",
      before.hash,
    );
    await w.apply(edit.id);
    assert.equal((await w.read("large.txt")).content, content + "edited\n");
    await w.undo(edit.id);
    assert.equal((await w.read("large.txt")).content, content);
    const deep = Array.from({ length: 16 }, (_, i) => "level" + i).join("/");
    await fs.mkdir(path.join(root, deep), { recursive: true });
    await fs.writeFile(path.join(root, deep, "deep.txt"), "deep");
    const folder = path.join(root, "many");
    await fs.mkdir(folder);
    for (let start = 0; start < 5002; start += 100)
      await Promise.all(
        Array.from({ length: Math.min(100, 5002 - start) }, (_, i) =>
          fs.writeFile(path.join(folder, `${start + i}.txt`), "x"),
        ),
      );
    const files = await w.files();
    assert.equal(files.length, 5004);
    assert(files.includes(deep + "/deep.txt"));
    await fs.writeFile(path.join(root, "matches.txt"), "needle\n".repeat(90));
    assert.equal((await w.search("needle")).length, 90);
    const output = await w.run(process.execPath, [
      "-e",
      'process.stdout.write("x".repeat(1200000))',
    ]);
    assert.equal(output.exit_code, 0);
    assert.equal(output.output.length, 1200000);
    await fs.mkdir(path.join(root, ".github"));
    await fs.mkdir(path.join(root, "node_modules"));
    await fs.writeFile(path.join(root, ".github", "config.json"), "{} ");
    await fs.writeFile(
      path.join(root, "node_modules", "fixture.js"),
      "module.exports=1",
    );
    await fs.writeFile(path.join(root, ".env"), "FIXTURE_ONLY=1");
    assert(!(await w.files()).includes(".env"));
    w.fullComputer = true;
    const unrestricted = await w.files();
    for (const file of [
      ".env",
      ".github/config.json",
      "node_modules/fixture.js",
    ])
      assert(unrestricted.includes(file), file);
    assert.equal((await w.read(".env")).content, "FIXTURE_ONLY=1");
    assert(
      !(await w.files(["node_modules"])).includes("node_modules/fixture.js"),
    );
    try {
      await fs.symlink(
        path.join(root, ".github/config.json"),
        path.join(root, "config-alias.json"),
      );
      const alias = await w.read("config-alias.json");
      const change = await w.prepare("config-alias.json", "{ }", alias.hash);
      await w.apply(change.id);
      assert.equal(
        await fs.readFile(path.join(root, ".github/config.json"), "utf8"),
        "{ }",
      );
      await w.undo(change.id);
    } catch (error) {
      if (!["EPERM", "EACCES"].includes(error.code)) throw error;
    }
    const external = path.join(base, "outside.key");
    await fs.writeFile(external, "dummy key fixture");
    assert.equal((await w.read(external)).content, "dummy key fixture");
    const outsideEdit = await w.prepare(external, "changed dummy fixture");
    await w.apply(outsideEdit.id);
    assert.equal(await fs.readFile(external, "utf8"), "changed dummy fixture");
    await w.undo(outsideEdit.id);
    w.fullComputer = false;
    await assert.rejects(w.read(external));
    assert(!(await w.files()).includes("node_modules/fixture.js"));
    console.log(
      "PASS: >1 MB read/edit/undo and command output, >5000 files, >12 directory levels and >60 search matches without app ceilings.",
    );
  } finally {
    w.cancel();
    await fs.rm(base, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
