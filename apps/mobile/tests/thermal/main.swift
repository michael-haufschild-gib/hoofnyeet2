import Foundation

let center = NotificationCenter()
var status = ProcessInfo.ThermalState.nominal
var samples = 0
var reports: [String] = []
var revisions: [Int] = []
func changed() {
    center.post(name: ProcessInfo.thermalStateDidChangeNotification, object: nil)
}

func monitor() -> FuryThermal {
    FuryThermal(center: center, read: {
        samples += 1
        if samples == 1 {
            status = .serious
            return .nominal
        }
        return status
    }, send: { reading in
        guard let name = reading["state"] as? String, let sequence = reading["sequence"] as? Int
        else { fatalError("malformed bridge reading") }
        reports.append(name)
        revisions.append(sequence)
    })
}

do {
    let heat = monitor()
    precondition(heat.snapshot["state"] as? String == "unknown")
    heat.resume()
    heat.resume()
    precondition(samples == 2 && reports == ["serious"], "read on both sides of registration")
    precondition(heat.snapshot["sequence"] as? Int == 1)
    changed()
    status = .critical
    changed()
    precondition(samples == 4 && reports == ["serious", "critical"])
    heat.pause()
    status = .fair
    changed()
    precondition(samples == 4 && reports.count == 2, "no samples while inactive")
    heat.resume()
    status = .nominal
    changed()
    precondition(reports == ["serious", "critical", "fair", "nominal"])
    precondition(revisions == [1, 2, 3, 4])
}

let before = samples
changed()
precondition(samples == before && reports.count == 4, "no samples after teardown")
print("Swift thermal observer passed")
