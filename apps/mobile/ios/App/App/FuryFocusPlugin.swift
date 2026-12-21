import AVFAudio
import Capacitor
import Foundation
import UIKit
import WebKit

@objc(FuryFocusPlugin)
public final class FuryFocusPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FuryFocusPlugin"
    public let jsName = "FuryFocus"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "acquire", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "abandon", returnType: CAPPluginReturnPromise)
    ]

    private let focus = FuryFocusState()
    private let queue = DispatchQueue(label: "invalid.kiln.fury.offline.focus")
    private var activeSession: AVAudioSession?
    private var observers: [NSObjectProtocol] = []
    private var resign: NSObjectProtocol?

    public override func load() {
        resign = NotificationCenter.default.addObserver(
            forName: UIApplication.willResignActiveNotification, object: nil, queue: .main
        ) { [weak self] _ in
            self?.leave(nil)
        }
    }

    deinit {
        if let resign { NotificationCenter.default.removeObserver(resign) }
        close()
    }

    private func snapshot() -> [String: Any] {
        ["sequence": focus.sequence, "state": focus.state.rawValue, "interruptedAt": focus.interruptedAt]
    }

    private func publish(_ changed: Bool, _ call: CAPPluginCall? = nil) {
        let result = snapshot()
        // Capacitor mutates its listener list on the bridge queue.
        let delivery = (bridge as? CapacitorBridge)?.dispatchQueue ?? .main
        delivery.async {
            if changed { self.notifyListeners("focusChange", data: result) }
            call?.resolve(result)
        }
    }

    @objc public func getState(_ call: CAPPluginCall) {
        queue.async { call.resolve(self.snapshot()) }
    }

    @objc public func acquire(_ call: CAPPluginCall) {
        let ticket = focus.ticket
        DispatchQueue.main.async {
            let visible = UIApplication.shared.applicationState == .active &&
                self.webView?.window?.windowScene?.activationState == .foregroundActive
            // A session activation may block. Keep the WebView's main queue free.
            self.queue.async {
                let changed = self.focus.acquire(ticket, eligible: visible, open: self.open, close: self.close)
                self.publish(changed, call)
            }
        }
    }

    @objc public func abandon(_ call: CAPPluginCall) {
        leave(call)
    }

    private func leave(_ call: CAPPluginCall?) {
        let previous = focus.cancelPending()
        let paused = call == nil ? previous : nil
        queue.async {
            let changed = self.focus.abandon(paused: paused, close: self.close)
            self.publish(changed, call)
        }
    }

    private func open(_ id: Int) -> Bool {
        let session = AVAudioSession.sharedInstance()
        guard session.category == .soloAmbient || session.category == .ambient,
              !session.secondaryAudioShouldBeSilencedHint else { return false }
        do {
            // Output only. Mix with other apps and honor the ring/silent switch.
            try session.setCategory(.ambient, mode: .default, options: [])
            observe(id, AVAudioSession.interruptionNotification, Self.interruption)
            observe(id, AVAudioSession.routeChangeNotification, Self.route)
            observe(id, AVAudioSession.mediaServicesWereLostNotification) { _ in .loss }
            observe(id, AVAudioSession.mediaServicesWereResetNotification) { _ in .loss }
            try session.setActive(true)
            activeSession = session
            return true
        } catch {
            close()
            return false
        }
    }

    private func close() {
        for observer in observers { NotificationCenter.default.removeObserver(observer) }
        observers.removeAll()
        let session = activeSession
        activeSession = nil
        // An interruption already deactivated our lease. Never change a session taken over elsewhere.
        guard let session, focus.state != .interrupted, session.category == .ambient else { return }
        do {
            try session.setActive(false)
        } catch {
            NSLog("FuryFocus: audio session release unavailable")
        }
    }

    private func observe(_ id: Int, _ name: Notification.Name,
                         _ parse: @escaping (Notification) -> FuryFocusState.Change?) {
        let observer = NotificationCenter.default.addObserver(forName: name, object: nil, queue: nil) {
            [weak self] note in
            guard let self, let change = parse(note) else { return }
            self.queue.async {
                self.publish(self.focus.signal(id, change, close: self.close))
            }
        }
        observers.append(observer)
    }

    private static func interruption(_ note: Notification) -> FuryFocusState.Change? {
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? NSNumber,
              let type = AVAudioSession.InterruptionType(rawValue: raw.uintValue) else { return .loss }
        switch type {
        case .began: return .interruption
        case .ended: return .gain
        @unknown default: return .loss
        }
    }

    private static func route(_ note: Notification) -> FuryFocusState.Change? {
        guard let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? NSNumber,
              AVAudioSession.RouteChangeReason(rawValue: raw.uintValue) == .oldDeviceUnavailable
        else { return nil }
        // The old route is stable even if a Bluetooth headset reconnected before delivery.
        guard let previous = note.userInfo?[AVAudioSessionRouteChangePreviousRouteKey]
                as? AVAudioSessionRouteDescription else { return .route }
        let external = previous.outputs.contains {
            $0.portType != .builtInSpeaker && $0.portType != .builtInReceiver
        }
        return external ? .route : nil
    }
}
