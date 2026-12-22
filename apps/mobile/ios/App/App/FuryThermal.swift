import Foundation

// All samples, subscriptions and lifecycle changes are serialized on main.
final class FuryThermal {
    private let center: NotificationCenter
    private let read: () -> ProcessInfo.ThermalState
    private let readSaving: () -> Bool
    private let send: ([String: Any]) -> Void
    private var observers: [NSObjectProtocol] = []
    private var generation = 0
    private var state: String?
    private var saving = false
    private var sequence = 0

    init(center: NotificationCenter = .default,
         read: @escaping () -> ProcessInfo.ThermalState = { ProcessInfo.processInfo.thermalState },
         readSaving: @escaping () -> Bool = {
             guard #available(macOS 12.0, *) else { return false }
             return ProcessInfo.processInfo.isLowPowerModeEnabled
         },
         send: @escaping ([String: Any]) -> Void) {
        self.center = center
        self.read = read
        self.readSaving = readSaving
        self.send = send
    }

    deinit { pause() }

    var snapshot: [String: Any] {
        ["sequence": sequence, "state": state ?? "unknown", "saving": saving]
    }

    func resume() {
        guard observers.isEmpty else { return }
        // Apple requires a thermal read before subscribing. Sample both after registration.
        _ = read()
        var names = [ProcessInfo.thermalStateDidChangeNotification]
        if #available(macOS 12.0, *) { names.append(.NSProcessInfoPowerStateDidChange) }
        let current = generation
        observers = names.map { name in
            center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                self?.sample(current)
            }
        }
        sample(current)
    }

    func pause() {
        generation += 1
        for observer in observers { center.removeObserver(observer) }
        observers.removeAll()
        state = nil
        saving = false
    }

    private func sample(_ current: Int) {
        guard current == generation else { return }
        let next: String
        switch read() {
        case .nominal: next = "nominal"
        case .fair: next = "fair"
        case .serious: next = "serious"
        case .critical: next = "critical"
        @unknown default: next = "unknown"
        }
        let lowPower = readSaving()
        // A callback from the previous activation must not overwrite a fresh snapshot.
        guard current == generation, next != state || lowPower != saving else { return }
        state = next
        saving = lowPower
        sequence += 1
        send(snapshot)
    }
}
