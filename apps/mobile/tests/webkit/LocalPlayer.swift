import AppKit
import WebKit

// Compile Capacitor's installed router and file handler unchanged on macOS.
// Only UIKit-dependent preferences and bridge constants are supplied here.
public struct InstanceConfiguration {
  public func getPluginConfig(_ key: String) -> Self { self }
  public func isPatchEnabled() -> Bool { false }
}
enum CapacitorBridge {
  static let fileStartIdentifier = "/_capacitor_file_"
  static let httpInterceptorStartIdentifier = "/_capacitor_http_interceptor_"
  static let httpInterceptorUrlParam = "u"
}

private final class Preferences: FuryProfileStore.Settings {
  var stored = [String: Data]()
  func read(_ key: String) throws -> Data? { stored[key] }
  func write(_ data: Data, for key: String) throws { stored[key] = data }
}

// The test panel stays offscreen. Give WebKit a visible surface so its own
// animation frames run while the bridge exercises native background and return.
private final class TestPanel: NSPanel {
  override var occlusionState: NSWindow.OcclusionState { .visible }
}

@MainActor
final class Local: NSObject, WKURLSchemeHandler, WKScriptMessageHandler, WKNavigationDelegate {
  let store: FuryProfileStore
  let progressFile: URL
  var saved: Data?
  var seen = Set<String>()
  var writes: [String] = []
  var subscribed = [String: [String: Any]]()
  var calls: [String] = []
  var view: WKWebView!
  let addr = "capacitor://localhost/"
  let handler = WebViewAssetHandler(router: CapacitorRouter())
  var ranges = 0
  var panel: NSPanel!
  init(_ game: URL, _ progress: URL) {
    store = FuryProfileStore(progress, Preferences())
    progressFile = progress.appendingPathComponent("progress.kv")
    super.init()
    handler.setAssetPath(game.path)
    handler.setServerUrl(URL(string: addr))
  }
  func start(_ bridge: String, _ setup: String) throws {
    let c = WKWebViewConfiguration()
    c.websiteDataStore = .nonPersistent()
    c.mediaTypesRequiringUserActionForPlayback = .all
    c.setURLSchemeHandler(self, forURLScheme: "capacitor")
    if #available(macOS 14.0, *) { c.preferences.inactiveSchedulingPolicy = .none }
    for key in ["bridge", "trace"] { c.userContentController.add(self, name: key) }
    let globals =
      "window.Capacitor={DEBUG:false,isLoggingEnabled:false,Plugins:{}};window.WEBVIEW_SERVER_URL='capacitor://localhost';window.CapacitorNativeConfig={cookiesEnabled:false,httpEnabled:false};"
    for script in [globals, bridge, setup] {
      c.userContentController.addUserScript(
        WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    let frame = NSRect(x: 0, y: 0, width: 390, height: 844)
    view = WKWebView(frame: frame, configuration: c)
    view.navigationDelegate = self
    panel = TestPanel(
      contentRect: frame, styleMask: [.nonactivatingPanel, .borderless], backing: .buffered,
      defer: false)
    panel.setFrameOrigin(NSPoint(x: -4096, y: -4096))
    panel.contentView = view
    panel.orderBack(nil)
    view.load(URLRequest(url: URL(string: addr)!))
    DispatchQueue.main.asyncAfter(deadline: .now() + 60) {
      self.view.evaluateJavaScript("document.body?.innerText?.slice(0,290)") { value, err in
        self.finish("timeout " + String(describing: value) + " " + String(describing: err), 1)
      }
    }
  }
  func finish(_ info: String, _ code: Int32) {
    print(info, seen.count, "local files,", ranges, "MP3s. Writes", writes)
    exit(code)
  }
  func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
    guard let url = task.request.url, url.host == "localhost", url.scheme == "capacitor",
      !url.pathComponents.contains("..")
    else {
      finish("blocked URL", 1)
      return
    }
    guard !url.path.hasPrefix("/_capacitor_") else {
      finish("unexpected route", 1)
      return
    }
    if url.pathExtension == "mp3" {
      guard task.request.value(forHTTPHeaderField: "Range") == "bytes=0-" else {
        finish("missing full range " + url.path, 1)
        return
      }
      ranges += 1
    }
    seen.insert(url.path)
    handler.webView(webView, start: task)
  }
  func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
    handler.webView(webView, stop: task)
  }
  func reply(_ call: [String: Any], _ data: [String: Any], _ keep: Bool = false) {
    var result = call
    result["success"] = true
    result["save"] = keep
    result["data"] = data
    result.removeValue(forKey: "options")
    do {
      let message = String(
        decoding: try JSONSerialization.data(withJSONObject: result), as: UTF8.self)
      view.evaluateJavaScript("window.Capacitor.fromNative(" + message + ");void 0") { _, error in
        if let error { self.finish(String(describing: error), 1) }
      }
    } catch { finish("bad message", 1) }
  }
  func userContentController(
    _ manager: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    if message.name == "trace" {
      guard let note = message.body as? String else { return }
      print(note)
      if note == "pause" {
        guard let event = subscribed["appStateChange"] else {
          finish("no listener", 1)
          return
        }
        reply(event, ["isActive": false], true)
      }
      if note == "return" {
        guard let event = subscribed["appStateChange"] else {
          finish("listener missing", 1)
          return
        }
        reply(event, ["isActive": true], true)
        view.evaluateJavaScript("window.dispatchEvent(new Event('appActive'))") { _, error in
          if let error { self.finish(String(describing: error), 1) }
        }
      }
      if note == "watch" || note == "continue" {
        guard let bytes = try? Data(contentsOf: progressFile) else {
          finish("missing career", 1)
          return
        }
        if note == "watch" {
          saved = bytes
        } else if saved != bytes {
          finish("spectator changed career", 1)
        }
      }
      if note.hasPrefix("error") { finish(note, 1) }
      if note == "pass" {
        let okay =
          ranges > 0 && seen.contains(where: { $0.hasSuffix(".wasm") })
          && calls.contains("FuryProfile.load") && writes.contains("hoof-and-yeet:fury")
          && calls.filter({ $0 == "FuryHaptics.available" }).count == 1
          && !subscribed.keys.contains("backButton")
        finish("local player", okay ? 0 : 1)
      }
      return
    }
    guard let call = message.body as? [String: Any], let plugin = call["pluginId"] as? String,
      let action = call["methodName"] as? String
    else { return }
    let options = call["options"] as? [String: Any] ?? [:]
    let method = plugin + "." + action
    calls.append(method)
    switch method {
    case "FuryProfile.load":
      do { reply(call, try store.load().json) } catch { finish("store load", 1) }
    case "FuryProfile.commit":
      let result = FuryProfileStore.reply(options, to: store)
      guard result["status"] as? String == "ok" else {
        finish("invalid commit", 1)
        return
      }
      writes.append(options["key"] as? String ?? "")
      reply(call, result)
    case "FuryFocus.getState", "FuryFocus.abandon":
      reply(call, ["state": "idle", "sequence": 0, "interruptedAt": 0])
    case "FuryFocus.acquire": reply(call, ["state": "denied", "sequence": 1, "interruptedAt": 0])
    case "App.getState": reply(call, ["isActive": true])
    case "App.addListener", "FuryFocus.addListener":
      if let event = options["eventName"] as? String { subscribed[event] = call }
    case "App.removeListener", "FuryFocus.removeListener":
      if let event = options["eventName"] as? String { subscribed.removeValue(forKey: event) }
    case "FuryHaptics.available": reply(call, ["supported": false])
    case "Haptics.impact": finish("haptic request without a motor", 1)
    default: finish("unexpected plugin " + method, 1)
    }
  }
  func webView(
    _ v: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error
  ) { finish(error.localizedDescription, 1) }
}

@main enum Entry {
  @MainActor static func main() throws {
    setbuf(stdout, nil)
    let args = CommandLine.arguments
    let base = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
    let app = NSApplication.shared
    app.setActivationPolicy(.prohibited)
    let local = Local(
      base.appendingPathComponent("output/mobile-native/ios/App/App/public"),
      URL(fileURLWithPath: args[1]))
    let bridge = try String(
      contentsOf: base.appendingPathComponent(
        "apps/mobile/node_modules/@capacitor/ios/Sources/Capacitor/assets/native-bridge.js"),
      encoding: .utf8)
    let setup = try args.dropFirst(2).map { try String(contentsOfFile: $0, encoding: .utf8) }
      .joined(separator: "\n")
    try local.start(bridge, setup)
    app.run()
  }
}
