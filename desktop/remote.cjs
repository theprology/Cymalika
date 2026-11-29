const { spawn } = require("node:child_process");
function remoteArguments(profile, command) {
  if (!profile || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(profile.host || ""))
    throw Error("Enter a hostname, IP address or SSH alias.");
  if (profile.user && !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(profile.user))
    throw Error("Invalid SSH username.");
  const port = Number(profile.port || 22);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error("SSH port must be 1–65535.");
  if (typeof command !== "string" || !command.trim() || command.includes("\0"))
    throw Error("Enter a command.");
  const args = [
    "-T",
    "-o",
    "BatchMode=yes",
    "-o",
    "StrictHostKeyChecking=yes",
    "-o",
    "ConnectTimeout=10",
  ];
  // An empty port honors an existing SSH alias's configured port.
  if (profile.port) args.push("-p", String(port));
  if (profile.identityFile) {
    if (
      typeof profile.identityFile !== "string" ||
      /[\r\n\0]/.test(profile.identityFile)
    )
      throw Error("Invalid identity file path.");
    args.push("-i", profile.identityFile);
  }
  if (profile.user) args.push("-l", profile.user);
  const quote = (s) => "'" + String(s).replaceAll("'", "'\\''") + "'";
  if (profile.directory && /[\r\n\0]/.test(profile.directory))
    throw Error("Invalid remote folder.");
  args.push(
    "--",
    profile.host,
    (profile.directory ? "cd -- " + quote(profile.directory) + " && " : "") +
      command,
  );
  return args;
}
class RemoteConnections {
  constructor(run = spawn) {
    this.run = run;
    this.processes = new Set();
  }
  cancel() {
    for (const p of this.processes) p.kill();
    this.processes.clear();
  }
  execute(profile, command) {
    const args = remoteArguments(profile, command);
    return new Promise((resolve, reject) => {
      const p = this.run("ssh", args, {
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
      this.processes.add(p);
      const chunks = [];
      p.stdout.on("data", (c) => chunks.push(c));
      p.stderr.on("data", (c) => chunks.push(c));
      p.on("error", (e) => {
        this.processes.delete(p);
        reject(
          Error(
            e.code === "ENOENT"
              ? "OpenSSH client is not installed. Install your operating system’s OpenSSH client, then test again."
              : e.message,
          ),
        );
      });
      p.on("close", (code, signal) => {
        this.processes.delete(p);
        resolve({
          connection: profile.name || profile.host,
          host: profile.host,
          command,
          exit_code: code,
          signal,
          output: Buffer.concat(chunks).toString("utf8"),
        });
      });
    });
  }
}
module.exports = { RemoteConnections, remoteArguments };
