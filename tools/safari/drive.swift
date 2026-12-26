// Drives Safari's engine (WKWebView) without opening a window on screen. macOS only.
//   swiftc -O tools/safari/drive.swift -o /tmp/drive
//   /tmp/drive http://localhost:5180/ 1200 850 tools/safari/journey.js /tmp/shot
// The script runs in the page; each "// SHOT name" line ends a part, prints what it returned
// and saves a picture. The page counts as hidden, so animations stand still.
import AppKit
import WebKit
let a = CommandLine.arguments
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let size = NSRect(x: 0, y: 0, width: Double(a[2])!, height: Double(a[3])!)
let conf = WKWebViewConfiguration()
conf.websiteDataStore = .nonPersistent()
conf.userContentController.addUserScript(WKUserScript(source: """
window.errs=[]; addEventListener('error',e=>errs.push('E '+e.message)); addEventListener('unhandledrejection',e=>errs.push('R '+(e.reason?.message??e.reason)));
const ce=console.error; console.error=(...x)=>{errs.push('C '+x.map(String).join(' ').slice(0,200)); ce(...x)};
""", injectionTime: .atDocumentStart, forMainFrameOnly: true))
let web = WKWebView(frame: size, configuration: conf)
let win = NSWindow(contentRect: NSRect(x: -5000, y: -5000, width: size.width, height: size.height), styleMask: [.borderless], backing: .buffered, defer: false)
win.contentView = web
win.orderBack(nil)
func shot(_ name: String) async {
  let c = WKSnapshotConfiguration()
  c.afterScreenUpdates = true
  if let img = try? await web.takeSnapshot(configuration: c), let t = img.tiffRepresentation,
     let png = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) {
    try? png.write(to: URL(fileURLWithPath: "\(a[5])_\(name).png"))
  } else { print("no picture for", name) }
}
Task { @MainActor in
  web.load(URLRequest(url: URL(string: a[1])!))
  try? await Task.sleep(nanoseconds: 4_000_000_000)
  // the script is split on lines "// SHOT name"
  let text = try! String(contentsOfFile: a[4], encoding: .utf8)
  var part = ""
  for line in text.components(separatedBy: "\n") + ["// SHOT end"] {
    if line.hasPrefix("// SHOT ") {
      do { print(try await web.callAsyncJavaScript(part, arguments: [:], in: nil, contentWorld: .page) ?? "-") } catch { print("FAILED", (error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error) }
      await shot(String(line.dropFirst(8)))
      part = ""
    } else { part += line + "\n" }
  }
  exit(0)
}
app.run()
