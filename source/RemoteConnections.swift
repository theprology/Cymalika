import Foundation

struct RemoteConnection {
  static func arguments(_ profile: [String: Any], _ command: String) throws -> [String] {
    func valid(_ text: String, _ pattern: String) -> Bool {
      text.range(of: pattern, options: .regularExpression) != nil
    }
    let host = profile["host"] as? String ?? ""
    let user = profile["user"] as? String ?? ""
    guard valid(host, "^[a-zA-Z0-9][a-zA-Z0-9._:-]*$") else { throw Failure("Enter a hostname, IP address or SSH alias.") }
    guard user.isEmpty || valid(user, "^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$") else { throw Failure("Invalid SSH username.") }
    let port = String(describing: profile["port"] ?? "")
    guard port.isEmpty || (Int(port).map { (1...65535).contains($0) } ?? false) else { throw Failure("SSH port must be 1–65535.") }
    guard !command.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, !command.contains("\0") else { throw Failure("Enter a command.") }
    var args = ["-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=10"]
    if !port.isEmpty { args += ["-p", port] }
    let key = profile["identityFile"] as? String ?? ""
    let directory = profile["directory"] as? String ?? ""
    guard !key.contains(where: { "\r\n\0".contains($0) }), !directory.contains(where: { "\r\n\0".contains($0) }) else { throw Failure("Invalid key path or remote folder.") }
    if !key.isEmpty { args += ["-i", NSString(string: key).expandingTildeInPath] }
    if !user.isEmpty { args += ["-l", user] }
    let quoted = "'" + directory.replacingOccurrences(of: "'", with: "'\\''") + "'"
    return args + ["--", host, (directory.isEmpty ? "" : "cd -- \(quoted) && ") + command]
  }
}

extension Bridge {
  func remoteCommand(_ id: String, _ args: [String: Any]) throws {
    try policy.require("commands")
    let profile = args["connection"] as? [String: Any] ?? [:]
    let command = args["command"] as? String ?? ""
    let arguments = try RemoteConnection.arguments(profile, command)
    let process = Process(), pipe = Pipe()
    process.executableURL = URL(fileURLWithPath: "/usr/bin/ssh")
    process.arguments = arguments
    process.standardInput = FileHandle.nullDevice
    process.standardOutput = pipe; process.standardError = pipe
    let output = NSMutableData(), lock = NSLock()
    pipe.fileHandleForReading.readabilityHandler = { handle in
      let data = handle.availableData
      lock.lock(); output.append(data); lock.unlock()
    }
    process.terminationHandler = { p in
      pipe.fileHandleForReading.readabilityHandler = nil
      let remaining = pipe.fileHandleForReading.readDataToEndOfFile()
      lock.lock(); output.append(remaining)
      let text = String(data: output as Data, encoding: .utf8) ?? "[Non-UTF8 output]"
      lock.unlock()
      DispatchQueue.main.async {
        self.processes.removeValue(forKey: id)
        self.reply(id, ["exit_code": p.terminationStatus, "output": text, "host": profile["host"] ?? "", "connection": profile["name"] ?? "", "command": command])
      }
    }
    do { try process.run(); processes[id] = process }
    catch { pipe.fileHandleForReading.readabilityHandler = nil; throw error }
  }
}
