import Foundation
import CryptoKit

// Large observations are kept losslessly on disk, outside the window's startup state.
final class HistoryStore {
  let root: URL
  let threshold = 16_384
  init(_ root: URL) { self.root = root }
  func archive(_ text: String) throws -> [String: Any] {
    let data = Data(text.utf8)
    let id = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    let folder = root.appendingPathComponent("history-results")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    let dest = folder.appendingPathComponent(id + ".txt")
    if !FileManager.default.fileExists(atPath: dest.path) {
      try data.write(to: dest, options: .atomic)
      try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: dest.path)
    }
    return ["archived_result": id, "total_bytes": data.count, "preview": String(text.prefix(1024)),
      "notice": "Full observation preserved on disk. Use read_tool_result with this archive_id and the returned next_offset to read it in pages. This preview is not the complete result."]
  }
  func compact(_ state: [String: Any]) throws -> ([String: Any], Bool) {
    var state = state, changed = false
    var chats = state["chats"] as? [[String: Any]] ?? []
    for i in chats.indices {
      var messages = chats[i]["messages"] as? [[String: Any]] ?? []
      for j in messages.indices {
        if messages[j]["role"] as? String == "tool", let text = messages[j]["content"] as? String, text.utf8.count > threshold {
          let ref = try archive(text)
          messages[j]["content"] = String(data: try JSONSerialization.data(withJSONObject: ref, options: [.sortedKeys]), encoding: .utf8)!
          changed = true
        }
      }
      chats[i]["messages"] = messages
    }
    state["chats"] = chats
    return (state, changed)
  }
  func load() throws -> [String: Any] {
    let file = root.appendingPathComponent("state.json")
    guard FileManager.default.fileExists(atPath: file.path) else { return [:] }
    let data = try Data(contentsOf: file, options: .mappedIfSafe)
    guard let original = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw NSError(domain: "History", code: 1, userInfo: [NSLocalizedDescriptionKey: "Saved history is invalid; the original file has not been changed."]) }
    let (state, changed) = try compact(original)
    if changed {
      let backup = root.appendingPathComponent("state.pre-archive.json")
      if !FileManager.default.fileExists(atPath: backup.path) { try FileManager.default.copyItem(at: file, to: backup) }
      try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: backup.path)
      try save(state)
    }
    return state
  }
  func save(_ value: [String: Any]) throws {
    let (state, _) = try compact(value)
    try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    let dest = root.appendingPathComponent("state.json")
    try JSONSerialization.data(withJSONObject: state).write(to: dest, options: .atomic)
    try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: dest.path)
  }
  func read(_ args: [String: Any]) throws -> [String: Any] {
    let id = args["archive_id"] as? String ?? ""
    guard id.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil else { throw NSError(domain: "History", code: 2, userInfo: [NSLocalizedDescriptionKey: "Use a valid archived observation ID."]) }
    let offset = max(0, (args["offset"] as? NSNumber)?.intValue ?? 0)
    let length = max(1, min(65_536, (args["length"] as? NSNumber)?.intValue ?? 16_384))
    let file = root.appendingPathComponent("history-results").appendingPathComponent(id + ".txt")
    let handle = try FileHandle(forReadingFrom: file); defer { try? handle.close() }
    let size = try handle.seekToEnd(); try handle.seek(toOffset: min(UInt64(offset), size))
    let bytes = [UInt8](try handle.read(upToCount: length + 4) ?? Data())
    var start = 0, end = min(length, bytes.count)
    while start < bytes.count && bytes[start] & 0xc0 == 0x80 { start += 1 }
    if end < bytes.count { while end > start && bytes[end] & 0xc0 == 0x80 { end -= 1 } }
    if end <= start && start < bytes.count {
      end = start + 1
      while end < bytes.count && bytes[end] & 0xc0 == 0x80 { end += 1 }
    }
    let next = min(UInt64(offset + end), size)
    return ["archive_id": id, "offset": offset + start, "next_offset": next, "total_bytes": size, "eof": next >= size,
      "text": String(decoding: bytes[start..<max(start,end)], as: UTF8.self)]
  }
}
