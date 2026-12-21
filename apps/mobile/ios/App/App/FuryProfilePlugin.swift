import Capacitor
import Foundation

@objc(FuryProfilePlugin)
public final class FuryProfilePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FuryProfilePlugin"
    public let jsName = "FuryProfile"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "load", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "commit", returnType: CAPPluginReturnPromise)
    ]

    private struct Keyboard: FuryProfileStore.Settings {
        private let key = "hoof-and-yeet:fury:keyboard"

        func read() throws -> Data? {
            guard let value = UserDefaults.standard.object(forKey: key) else { return nil }
            guard let bytes = value as? Data else { throw CocoaError(.fileReadCorruptFile) }
            return bytes
        }

        func write(_ bytes: Data) throws {
            let defaults = UserDefaults.standard
            defaults.set(bytes, forKey: key)
            guard defaults.synchronize(), defaults.data(forKey: key) == bytes else {
                throw CocoaError(.fileWriteUnknown)
            }
        }
    }

    // Capacitor invokes plugin methods on its serial bridge queue, off the UI thread.
    private var store: FuryProfileStore?

    @objc public func load(_ call: CAPPluginCall) {
        store = nil
        do {
            let root = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                   appropriateFor: nil, create: true)
            let files = FuryProfileStore(root.appendingPathComponent("Fury", isDirectory: true), Keyboard())
            let snapshot = try files.load()
            store = files
            call.resolve(snapshot.json)
        } catch {
            call.reject("Cannot read the local profile.")
        }
    }

    @objc public func commit(_ call: CAPPluginCall) {
        call.resolve(FuryProfileStore.reply(call.jsObjectRepresentation, to: store))
    }
}
