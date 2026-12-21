import Capacitor
import Foundation
import UIKit

@objc(FuryThermalPlugin)
public final class FuryThermalPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FuryThermalPlugin"
    public let jsName = "FuryThermal"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private var activity: [NSObjectProtocol] = []
    private lazy var heat = FuryThermal(send: { [weak self] value in
        // Capacitor owns its listener list on the bridge queue.
        let queue = (self?.bridge as? CapacitorBridge)?.dispatchQueue ?? .main
        queue.async { [weak self] in self?.notifyListeners("thermalChange", data: value) }
    })

    deinit {
        for token in activity { NotificationCenter.default.removeObserver(token) }
    }

    @objc public func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.activity.isEmpty { self.observe() }
            call.resolve(self.heat.snapshot)
        }
    }

    private func observe() {
        let center = NotificationCenter.default
        activity = [
            center.addObserver(forName: UIApplication.didBecomeActiveNotification,
                               object: nil, queue: .main) { [weak self] _ in self?.heat.resume() },
            center.addObserver(forName: UIApplication.willResignActiveNotification,
                               object: nil, queue: .main) { [weak self] _ in self?.heat.pause() }
        ]
        if UIApplication.shared.applicationState == .active { heat.resume() }
    }

    @objc public func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            for token in self.activity { NotificationCenter.default.removeObserver(token) }
            self.activity.removeAll()
            self.heat.pause()
            call.resolve()
        }
    }
}
