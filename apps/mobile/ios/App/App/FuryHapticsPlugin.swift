import Capacitor
import CoreHaptics
import Foundation

@objc(FuryHapticsPlugin)
public final class FuryHapticsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FuryHapticsPlugin"
    public let jsName = "FuryHaptics"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "available", returnType: CAPPluginReturnPromise)
    ]

    @objc public func available(_ call: CAPPluginCall) {
        // Only the installed UIKit feedback generator plays an impact.
        let hardware = CHHapticEngine.capabilitiesForHardware()
        call.resolve(["supported": hardware.supportsHaptics])
    }
}
