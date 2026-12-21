import Foundation

// All samples, subscriptions and lifecycle changes are serialized on main.
final class FuryThermal {
    private let center: NotificationCenter
    private let read: () -> ProcessInfo.ThermalState
    private let send: ([String: Any]) -> Void
    private var observer: NSObjectProtocol?
    private var state: String?
    private var sequence = 0

    init(center: NotificationCenter = .default,
         read: @escaping () -> ProcessInfo.ThermalState = { ProcessInfo.processInfo.thermalState },
         send: @escaping ([String: Any]) -> Void) {
        self.center = center
        self.read = read
        self.send = send
    }

    deinit { pause() }

    var snapshot: [String: Any] {
        ["sequence": sequence, "state": state ?? "unknown"]
    }

    func resume() {
        guard observer == nil else { return }
        // Apple requires a read before subscribing. Sample again to close the race.
        _ = read()
        observer = center.addObserver(forName: ProcessInfo.thermalStateDidChangeNotification,
                                      object: nil, queue: .main) { [weak self] _ in
            self?.sample()
        }
        sample()
    }

    func pause() {
        if let observer { center.removeObserver(observer) }
        observer = nil
        state = nil
    }

    private func sample() {
        guard observer != nil else { return }
        let next: String
        switch read() {
        case .nominal: next = "nominal"
        case .fair: next = "fair"
        case .serious: next = "serious"
        case .critical: next = "critical"
        @unknown default: next = "unknown"
        }
        guard next != state else { return }
        state = next
        sequence += 1
        send(snapshot)
    }
}
