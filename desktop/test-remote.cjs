const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { RemoteConnections, remoteArguments } = require("./remote.cjs");
const profile = {
  host: "my-vps",
  user: "deploy",
  directory: "/srv/a'b; $(touch nope)",
  identityFile: "/keys/key with spaces",
  port: "2222",
};
const args = remoteArguments(profile, "git status --short");
assert(args.includes("StrictHostKeyChecking=yes"));
assert(args.includes("BatchMode=yes"));
assert.deepEqual(args.slice(-3, -1), ["--", "my-vps"]);
assert.equal(
  args.at(-1),
  "cd -- '/srv/a'\\''b; $(touch nope)' && git status --short",
);
assert(!remoteArguments({ host: "alias" }, "pwd").includes("-p"));
for (const host of [
  "-oProxyCommand=bad",
  "x;touch nope",
  "user@host",
  "x\nfoo",
])
  assert.throws(() => remoteArguments({ host }, "pwd"));
for (const port of ["0", "65536", "22 -oX"])
  assert.throws(() => remoteArguments({ host: "safe", port }, "pwd"));
assert.throws(() => remoteArguments({ host: "safe", user: "-oX" }, "pwd"));
assert.throws(() => remoteArguments({ host: "safe" }, "\0"));
(async () => {
  let child, invocation;
  const remote = new RemoteConnections((...a) => {
    invocation = a;
    child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = () => child.emit("close", null, "SIGTERM");
    return child;
  });
  const promise = remote.execute(profile, "pwd");
  assert.equal(invocation[0], "ssh");
  assert.equal(invocation[2].shell, false);
  child.stdout.emit("data", Buffer.from("/srv/project\n"));
  child.stderr.emit("data", Buffer.from("warning\n"));
  child.emit("close", 0, null);
  const r = await promise;
  assert.equal(r.exit_code, 0);
  assert.match(r.output, /\/srv\/project/);
  assert.match(r.output, /warning/);
  const stopped = remote.execute(profile, "sleep 100");
  remote.cancel();
  assert.equal((await stopped).signal, "SIGTERM");
  const failed = remote.execute(profile, "pwd");
  child.emit("error", Object.assign(Error("missing"), { code: "ENOENT" }));
  await assert.rejects(failed, /OpenSSH/);
  console.log(
    "Remote connections: validation, argv isolation, host-key checks, output, cancellation and missing client passed.",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
