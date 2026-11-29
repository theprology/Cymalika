const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { existsSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const run = promisify(execFile);
function githubCLI() {
  return (
    [
      path.join(os.homedir(), "bin", "gh"),
      path.join(os.homedir(), ".local", "bin", "gh"),
      "/opt/homebrew/bin/gh",
      "/usr/local/bin/gh",
      "/usr/bin/gh",
      path.join(
        process.env.ProgramFiles || "C:\\Program Files",
        "GitHub CLI",
        "gh.exe",
      ),
    ].find((p) => existsSync(p)) || "gh"
  );
}
function githubRequest(a) {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(
      a.repository || "",
    )
  )
    throw Error("Enter a GitHub repository as owner/name.");
  const req = a.request || {},
    body = req.body || {};
  if (
    ![
      "initialize",
      "notifications/initialized",
      "tools/list",
      "tools/call",
    ].includes(body.method)
  )
    throw Error("Unsupported GitHub MCP method.");
  if (body.method === "tools/call") {
    const [owner, repo] = a.repository.split("/"),
      args = body.params?.arguments || {};
    if (
      String(args.owner || "").toLowerCase() !== owner.toLowerCase() ||
      String(args.repo || "").toLowerCase() !== repo.toLowerCase()
    )
      throw Error("This GitHub connection is scoped to " + a.repository + ".");
  }
  const headers = {};
  for (const [k, v] of Object.entries(req.headers || {}))
    if (
      [
        "accept",
        "mcp-protocol-version",
        "mcp-session-id",
        "mcp-method",
        "mcp-name",
      ].includes(k.toLowerCase())
    )
      headers[k] = v;
  return {
    url: "https://api.githubcopilot.com/mcp/",
    body,
    headers,
    includeHeaders: true,
  };
}
async function githubMCP(
  a,
  request,
  signal,
  authenticate = async () =>
    (
      await run(githubCLI(), ["auth", "token", "--hostname", "github.com"], {
        windowsHide: true,
        signal,
      })
    ).stdout.trim(),
) {
  const req = githubRequest(a);
  let token;
  try {
    token = await authenticate();
  } catch {
    throw Error(
      "Sign in with GitHub CLI on this computer first: gh auth login.",
    );
  }
  if (!/^[A-Za-z0-9_]{20,}$/.test(token || ""))
    throw Error(
      "The existing GitHub login did not return a usable credential.",
    );
  try {
    const result = await request(
      { ...req, headers: { ...req.headers, Authorization: "Bearer " + token } },
      signal,
    );
    return JSON.parse(JSON.stringify(result).replaceAll(token, "[redacted]"));
  } catch (e) {
    throw Error(String(e.message || e).replaceAll(token, "[redacted]"));
  }
}
module.exports = { githubMCP, githubRequest };
