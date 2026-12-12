import pathlib,tempfile,threading,http.server,subprocess,json
repo=pathlib.Path(__file__).resolve().parent.parent
class Handler(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/blocked':self.send_response(302);self.send_header('Location','http://localhost:'+str(self.server.server_port)+'/good');self.end_headers();return
  self.send_response(404 if self.path=='/missing' else 200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<html><head><title>CyMalika Browser Fixture</title></head><body><h1>Browser loaded successfully</h1></body></html>')
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
s=(repo/'source/Advanced.swift').read_text();prefix=s[:s.index('struct SnapshotBudget')];browser=s[s.index('final class BrowserController:'):s.index('// Separate from the selected coding project')]
fixture='''
struct Failure: LocalizedError { let message: String; init(_ s:String){message=s}; var errorDescription:String?{message} }
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let policy = AccessPolicy()
policy.grants.insert("browser")
let base = "http://127.0.0.1:PORT"
policy.origins.insert(base)
policy.origins.insert("http://127.0.0.1:1")
let browser = BrowserController(policy)
func waitFor(_ description:String, _ condition:()->Bool) {
 let until=Date().addingTimeInterval(20)
 while !condition() && Date()<until { RunLoop.main.run(until:Date().addingTimeInterval(0.03)) }
 if !condition() { print("DEBUG STATUS", browser.statusLabel?.stringValue ?? "nil", "ERROR", browser.navigationError ?? "nil"); fputs("FAIL: \\(description)\\n",stderr);exit(1) }
}
_ = try browser.open(base+"/good")
assert(browser.statusLabel!.stringValue.contains("Loading"))
assert(browser.pageNotice!.isHidden == false)
assert(browser.view!.frame.width>100 && browser.view!.frame.height>100)
waitFor("normal page", {browser.statusLabel!.stringValue.hasPrefix("Loaded")})
var readFinished=false
browser.read { result in
 switch result {
 case .success(let value):assert((value as! [String:Any])["text"] as? String == "Browser loaded successfully")
 case .failure(let error):fatalError(error.localizedDescription)
 }
 readFinished=true
}
waitFor("read page",{readFinished})
_ = try browser.open("http://127.0.0.1:1/unreachable")
waitFor("visible load failure",{browser.navigationError != nil})
assert(browser.pageNotice!.isHidden == false)
assert(browser.statusLabel!.stringValue.contains("could not open"))
browser.read { result in
 if case .success = result { fatalError("Failed navigation must not return blank success") }
}
_ = try browser.open(base+"/missing")
waitFor("HTTP failure status",{browser.statusLabel!.stringValue.contains("HTTP 404")})
assert(browser.pageNotice!.isHidden)
_ = try browser.open(base+"/blocked")
waitFor("blocked redirect",{browser.navigationError?.contains("not allowed") == true})
_ = try browser.open(base+"/good")
waitFor("recovery after failure",{browser.statusLabel!.stringValue.hasPrefix("Loaded")})
assert(browser.navigationError == nil)
browser.webViewWebContentProcessDidTerminate(browser.view!)
assert(browser.pageNotice!.isHidden == false)
assert(browser.statusLabel!.stringValue.contains("stopped responding"))
browser.close()
assert(browser.view == nil && browser.window == nil)
print("PASS: actual native browser loading UI, visible page, nonzero layout, connection failure, blocked redirect, HTTP 404, recovery and renderer failure.")
'''.replace('PORT',str(server.server_port))
with tempfile.TemporaryDirectory(prefix='cymalika-browser-test-') as temp:
 p=pathlib.Path(temp);(p/'main.swift').write_text(prefix+browser+fixture)
 subprocess.run(['xcrun','swiftc','-swift-version','5','-framework','AppKit','-framework','WebKit',str(p/'main.swift'),'-o',str(p/'test')],check=True)
 subprocess.run([str(p/'test')],check=True,timeout=100)
server.shutdown()
