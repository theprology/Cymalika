const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { Workspace } = require("./core.cjs");
(async () => {
  const temp = await fs.mkdtemp(
    path.join(os.tmpdir(), "cymalika-credentials-"),
  );
  try {
    const root = path.join(temp, "project"),
      folder = path.join(root, ".local", "hackerone-owner-connection");
    await fs.mkdir(folder, { recursive: true });
    await fs.writeFile(
      path.join(folder, "credential.json"),
      JSON.stringify({
        version: 1,
        identifier: "private-fixture-user",
        token: "private-fixture-token",
      }),
      { mode: 0o600 },
    );
    await fs.writeFile(
      path.join(folder, "review.json"),
      JSON.stringify({ purpose: "read-only verification" }),
    );
    await fs.writeFile(
      path.join(temp, "outside.json"),
      JSON.stringify({ token: "outside-secret" }),
    );
    await fs.symlink(
      path.join(temp, "outside.json"),
      path.join(folder, "escape.json"),
    );
    const w = new Workspace(path.join(temp, "state"));
    await w.init();
    await w.select(root);
    assert.equal(w.fullComputer, false);
    const rows = await w.credentialLocations("hackerone");
    assert.equal(
      rows[0].path,
      ".local/hackerone-owner-connection/credential.json",
    );
    assert.deepEqual(rows[0].credential_fields_present, [
      "identifier",
      "token",
    ]);
    assert.equal(rows.length, 2);
    const serialized = JSON.stringify(rows);
    for (const secret of [
      "private-fixture-user",
      "private-fixture-token",
      "outside-secret",
    ])
      assert(!serialized.includes(secret));
    assert(rows.every((x) => x.secret_values_returned === false));
    await assert.rejects(w.credentialLocations("../outside"));
    w.grants.delete("files");
    await assert.rejects(w.credentialLocations("hackerone"), /Enable/);
    console.log(
      "PASS: saved credential discovery finds hidden project config without returning secrets or following symlinks; file permission gates remain effective.",
    );
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
