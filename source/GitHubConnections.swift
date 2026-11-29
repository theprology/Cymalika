import Foundation

extension Bridge {
  func githubMCP(_ id: String, _ args: [String: Any]) throws {
    try policy.require("extensions")
    let repository = args["repository"] as? String ?? ""
    guard repository.range(of: "^[A-Za-z0-9][A-Za-z0-9_.-]*/[A-Za-z0-9][A-Za-z0-9_.-]*$", options: .regularExpression) != nil,
      let request = args["request"] as? [String: Any], let body = request["body"] as? [String: Any],
      let method = body["method"] as? String,
      ["initialize", "notifications/initialized", "tools/list", "tools/call"].contains(method)
    else { throw Failure("Invalid repository or GitHub MCP request.") }
    if method == "tools/call" {
      let target = repository.split(separator: "/").map(String.init)
      let parameters = body["params"] as? [String: Any] ?? [:]
      let values = parameters["arguments"] as? [String: Any] ?? [:]
      guard (values["owner"] as? String)?.lowercased() == target[0].lowercased(),
        (values["repo"] as? String)?.lowercased() == target[1].lowercased()
      else { throw Failure("This GitHub connection is scoped to \(repository).") }
    }
    let home = FileManager.default.homeDirectoryForCurrentUser.path
    let candidates = [home + "/bin/gh", home + "/.local/bin/gh", "/opt/homebrew/bin/gh", "/usr/local/bin/gh", "/usr/bin/gh"]
    guard let executable = candidates.first(where: { FileManager.default.isExecutableFile(atPath: $0) })
    else { throw Failure("Install GitHub CLI and sign in with gh auth login first.") }
    let epoch = policy.epoch
    let process = Process(), pipe = Pipe()
    process.executableURL = URL(fileURLWithPath: executable)
    process.arguments = ["auth", "token", "--hostname", "github.com"]
    process.standardInput = FileHandle.nullDevice
    process.standardOutput = pipe; process.standardError = FileHandle.nullDevice
    let result = NSMutableData(), lock = NSLock()
    pipe.fileHandleForReading.readabilityHandler = { handle in
      let data = handle.availableData; lock.lock(); result.append(data); lock.unlock()
    }
    process.terminationHandler = { p in
      pipe.fileHandleForReading.readabilityHandler = nil
      let tail = pipe.fileHandleForReading.readDataToEndOfFile()
      lock.lock(); result.append(tail)
      let token = String(data: result as Data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      lock.unlock()
      DispatchQueue.main.async {
        self.processes.removeValue(forKey: id)
        guard self.policy.epoch == epoch, self.policy.grants.contains("extensions") else {
          self.reply(id, error: "GitHub connection was disconnected."); return
        }
        guard p.terminationStatus == 0, token.range(of: "^[A-Za-z0-9_]{20,}$", options: .regularExpression) != nil else {
          self.reply(id, error: "Sign in with GitHub CLI on this computer first: gh auth login."); return
        }
        var headers: [String: String] = [:]
        for (key,value) in request["headers"] as? [String: String] ?? [:] {
          if ["accept", "mcp-protocol-version", "mcp-session-id", "mcp-method", "mcp-name"].contains(key.lowercased()) { headers[key] = value }
        }
        headers["Authorization"] = "Bearer " + token
        self.network(id, ["url":"https://api.githubcopilot.com/mcp/", "headers":headers, "body":body, "includeHeaders":true], redactedSecret: token, requiredGrant: "extensions")
      }
    }
    do { try process.run(); processes[id] = process }
    catch { pipe.fileHandleForReading.readabilityHandler = nil; throw Failure("GitHub CLI could not be started.") }
  }
}
