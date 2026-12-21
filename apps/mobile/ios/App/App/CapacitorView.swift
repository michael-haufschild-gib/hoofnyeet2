import SwiftUI
import Capacitor

final class FuryBridgeController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(FuryProfilePlugin())
        bridge?.registerPluginInstance(FuryFocusPlugin())
        bridge?.registerPluginInstance(FuryThermalPlugin())
        bridge?.registerPluginInstance(FuryHapticsPlugin())
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        FuryBridgeController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
