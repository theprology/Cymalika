import json, pathlib, subprocess, tempfile
repo = pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='cymalika-history-native-') as folder:
    folder = pathlib.Path(folder)
    (folder/'main.swift').write_text('''import Foundation
let store = HistoryStore(URL(fileURLWithPath: CommandLine.arguments[1]))
let state = try store.load()
let chats = state["chats"] as? [[String:Any]] ?? []
let messages = chats.first?["messages"] as? [[String:Any]] ?? []
if CommandLine.arguments.contains("--fixture") {
  let content = messages[1]["content"] as! String
  let ref = try JSONSerialization.jsonObject(with: Data(content.utf8)) as! [String:Any]
  let id = ref["archived_result"] as! String
  var offset = 0, restored = ""
  while true {
    let page = try store.read(["archive_id":id,"offset":offset,"length":16383])
    restored += page["text"] as! String
    if page["eof"] as! Bool { break }
    let next = (page["next_offset"] as! NSNumber).intValue
    precondition(next > offset); offset = next
  }
  let original = try String(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]).appendingPathComponent("expected.txt"), encoding:.utf8)
  precondition(restored == original)
  let tiny = try store.archive("😀abc")
  let page = try store.read(["archive_id":tiny["archived_result"]!,"length":1])
  precondition(page["text"] as? String == "😀")
}
print("History loaded; conversations: \\(chats.count)")
''')
    executable = folder/'history-check'
    subprocess.run(['xcrun','swiftc','-swift-version','5','-O',str(repo/'source/HistoryStore.swift'),str(folder/'main.swift'),'-o',str(executable)],check=True)
    state_dir=folder/'data';state_dir.mkdir()
    large=json.dumps({'matches':'code😀 café\n'*40000},ensure_ascii=False)
    (state_dir/'expected.txt').write_text(large)
    state={'settings':{'model':'existing-model'},'session':{'chatId':'a'},'chats':[{'id':'a','display':[{'role':'assistant','content':'Keep my answer'}],'messages':[{'role':'user','content':'Keep my request'},{'role':'tool','content':large},{'role':'tool','content':large}]}]}
    source=json.dumps(state,ensure_ascii=False);(state_dir/'state.json').write_text(source)
    subprocess.run([str(executable),str(state_dir),'--fixture'],check=True)
    compact=json.loads((state_dir/'state.json').read_text())
    assert compact['settings']==state['settings'] and compact['session']==state['session']
    assert compact['chats'][0]['display']==state['chats'][0]['display']
    assert (state_dir/'state.pre-archive.json').read_text()==source
    assert (state_dir/'state.json').stat().st_size<12000
    print('PASS: native lossless history migration, exact backup, Unicode paging and preserved chat/model/session.')
