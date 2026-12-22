import Foundation

let center = NotificationCenter()
var status = ProcessInfo.ThermalState.nominal
var saving = true
var duringPowerRead: (() -> Void)?
var samples = 0
var reports: [String] = []
var modes: [Bool] = []
var revisions: [Int] = []
func changed() {
    center.post(name: ProcessInfo.thermalStateDidChangeNotification, object: nil)
}

func powerChanged() {
    guard #available(macOS 12.0, *) else { fatalError("Power tests require macOS 12") }
    center.post(name: .NSProcessInfoPowerStateDidChange, object: nil)
}

func monitor() -> FuryThermal {
    FuryThermal(center: center, read: {
        samples += 1
        if samples == 1 {
            status = .serious
            return .nominal
        }
        return status
    }, readSaving: {
        let value = saving
        let interrupt = duringPowerRead
        duringPowerRead = nil
        interrupt?()
        return value
    }, send: { reading in
        guard let name = reading["state"] as? String, let sequence = reading["sequence"] as? Int,
              let enabled = reading["saving"] as? Bool
        else { fatalError("malformed bridge reading") }
        reports.append(name)
        modes.append(enabled)
        revisions.append(sequence)
    })
}

do {
    let heat = monitor()
    precondition(heat.snapshot["state"] as? String == "unknown")
    precondition(heat.snapshot["saving"] as? Bool == false)
    heat.resume()
    heat.resume()
    precondition(samples == 2 && reports == ["serious"], "read on both sides of registration")
    precondition(heat.snapshot["sequence"] as? Int == 1)
    precondition(heat.snapshot["saving"] as? Bool == true)
    changed()
    status = .critical
    changed()
    precondition(samples == 4 && reports == ["serious", "critical"])
    saving = false
    powerChanged()
    powerChanged()
    saving = true
    powerChanged()
    precondition(samples == 7 && modes == [true, true, false, true], "deduplicate the pair")
    heat.pause()
    precondition(heat.snapshot["state"] as? String == "unknown")
    precondition(heat.snapshot["saving"] as? Bool == false)
    status = .fair
    saving = false
    changed()
    powerChanged()
    precondition(samples == 7 && reports.count == 4, "no samples while inactive")
    heat.resume()
    status = .nominal
    changed()
    saving = true
    powerChanged()
    precondition(samples == 11 && modes == [true, true, false, true, false, false, true])
    precondition(reports == ["serious", "critical", "critical", "critical", "fair", "nominal", "nominal"])

    // Finish an old callback after the next activation has already sampled both values.
    saving = false
    duringPowerRead = {
        heat.pause()
        saving = true
        heat.resume()
    }
    powerChanged()
    precondition(samples == 14 && reports.last == "nominal" && modes.last == true)
    precondition(revisions == [1, 2, 3, 4, 5, 6, 7, 8])
}

let before = samples
changed()
powerChanged()
precondition(samples == before && reports.count == 8, "no samples after teardown")
print("Swift thermal observer passed")
