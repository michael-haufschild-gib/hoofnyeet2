import CryptoKit
import Darwin
import Foundation

@main
struct FuryProfileStoreTest {
    static let game = "hoof-and-yeet:fury"
    static let legacy = game + ":v1"
    static let keys = game + ":keyboard"
    static let motor = game + ":vibration"
    static let boot = "kiln:boot"
    static let first = #"{"version":20,"data":{"pony":"🐴"}}"#
    static let next = #"{"version":20,"data":{"stop":12}}"#
    static let token = #"{"version":1,"data":{}}"#
    static let bindings = #"{"version":2,"data":{}}"#
    static let off = #"{"version":1,"data":{"enabled":false}}"#

    final class Keys: FuryProfileStore.Settings {
        var values: [String: Data] = [:]
        var reject = false
        var failEarly = false
        var attempts = 0
        func read(_ key: String) -> Data? { values[key] }
        func write(_ data: Data, for key: String) throws {
            attempts += 1
            if failEarly { throw CocoaError(.fileWriteUnknown) }
            values[key] = data
            if reject { throw CocoaError(.fileWriteUnknown) }
        }
    }

    static func check(_ condition: @autoclosure () throws -> Bool, line: Int = #line) {
        do {
            if try condition() { return }
        } catch { fatalError("Unexpected error at line \(line)") }
        fatalError("Unexpected profile result at line \(line)")
    }

    static func contract(_ home: URL, _ input: String) throws {
        let store = FuryProfileStore(home, Keys())
        let loaded = try store.load()
        let cases = try String(contentsOfFile: input, encoding: .utf8).split(separator: "\n")
        check(cases.count == 13)
        var keys = Set<String>()
        for (index, line) in cases.enumerated() {
            let row = line.split(separator: "\t").map(String.init)
            keys.insert(row[1])
            let status = store.commit(loaded.generation, row[1], row[2], index + 1)
            if row[0] != status {
                fatalError("Check native guard for \(row[1]) at case \(index + 1)")
            }
        }
        check(keys == Set(loaded.records.map(\.key)))
    }

    static func generations(_ home: URL) throws {
        try Data("legacy".utf8).write(to: home.appendingPathComponent("legacy.kv"))
        let owner = FuryProfileStore(home, Keys())
        let fresh = try owner.load()
        check(fresh.records.count == 5)
        check(fresh.records.first { $0.key == game }?.revision == 0)
        check(fresh.records.first { $0.key == legacy }?.text == "legacy")
        let json = try JSONSerialization.data(withJSONObject: fresh.json)
        let reply = try JSONSerialization.jsonObject(with: json) as? [String: Any]
        let rows = reply?["records"] as? [[String: Any]]
        check(rows?.filter { $0["text"] is NSNull }.count == 4)

        let old = fresh.generation
        check(owner.commit(old, game, first, 1) == "ok")
        let other = FuryProfileStore(home, Keys())
        let gen = try other.load().generation
        check(gen != old)
        check(owner.commit(old, boot, token, 4) == "blocked")
        check(other.commit(old, game, next, 2) == "blocked")
        check(other.commit(gen, game, first, 1) == "ok")
        check(other.commit(gen, game, next, 1) == "blocked")
        check(other.commit(gen, game, next, 0) == "blocked")
        check(other.commit(gen, game, next, 9007199254740992) == "blocked")
        check(other.commit(gen, game, nil, 2) == "blocked")
        check(other.commit(gen, game, token, 2) == "blocked")
        check(other.commit(gen, game, next.replacingOccurrences(of: "20", with: "21"), 3) == "blocked")
        check(other.commit(gen, boot, bindings, 4) == "blocked")
        check(other.commit(gen, boot, nil, 4) == "blocked")
        check(other.commit(gen, legacy, first, 4) == "blocked")
        check(other.commit(gen, "../other", first, 4) == "blocked")
        check(other.commit(gen, boot, token, 4) == "ok")
        check(other.commit(gen, game, next, 3) == "ok")
        let reload = try other.load()
        check(reload.records.first { $0.key == boot }?.text == token)
        check(reload.records.first { $0.key == game }?.text == next)
        check(reload.records.first { $0.key == game }?.revision == 3)
        check(other.commit(gen, game, first, 5) == "blocked")
        check(other.commit(reload.generation, game, first, 2) == "blocked")
    }

    static func preferences(_ home: URL) throws {
        let settings = Keys()
        let store = FuryProfileStore(home, settings)
        let gen = try store.load().generation
        settings.reject = true
        check(store.commit(gen, keys, bindings, 1) == "blocked")
        settings.reject = false
        check(store.commit(gen, keys, bindings, 1) == "ok")
        check(settings.attempts == 2)
        let current = try store.load()
        check(current.records.first { $0.key == keys }?.text == bindings)
        var job: [String: Any] = ["key": keys, "generation": current.generation, "revision": 2]
        check(FuryProfileStore.reply(job, to: store)["status"] as? String == "blocked")
        job["text"] = false
        check(FuryProfileStore.reply(job, to: store)["status"] as? String == "blocked")
        job["text"] = NSNull()
        for value: Any in [true, -1, 1.5, Double.nan, 9007199254740992, "2"] as [Any] {
            job["revision"] = value
            check(FuryProfileStore.reply(job, to: store)["revision"] as? Int == 0)
        }
        job["revision"] = 2
        let json = try JSONSerialization.data(withJSONObject: job)
        let deletion = try JSONSerialization.jsonObject(with: json) as? [String: Any] ?? [:]
        let unopened = FuryProfileStore.reply(deletion, to: nil)
        check(unopened["revision"] as? Int == 2 && unopened["status"] as? String == "blocked")
        check(FuryProfileStore.reply(deletion, to: store)["status"] as? String == "ok")
        let result = try FuryProfileStore(home, settings).load()
        check(result.records.first { $0.key == keys }?.revision == 2)
        check(result.records.first { $0.key == keys }?.text == nil)
        let id = try store.load().generation
        settings.reject = true
        check(store.commit(id, keys, bindings, 3) == "blocked")
        settings.reject = false
        settings.failEarly = true
        check(store.commit(id, keys, nil, 4) == "blocked")
        settings.failEarly = false
        check(store.commit(id, keys, nil, 4) == "ok")
        check(try store.load().records.first { $0.key == keys }?.revision == 4)
        settings.values[keys] = Data([7])
        let invalid = try store.load()
        check(invalid.records.first { $0.key == keys }?.blocked == true)
        check(store.commit(invalid.generation, keys, bindings, 7) == "blocked")
        check(store.commit(invalid.generation, game, first, 6) == "ok")
        check(settings.values[keys] == Data([7]))
    }

    static func vibration(_ home: URL) throws {
        let settings = Keys()
        let old = FuryProfileStore(home, settings)
        let original = try old.load().generation
        check(old.commit(original, keys, bindings, 1) == "ok")
        check(old.commit(original, motor, nil, 2) == "blocked")
        check(old.commit(original, motor, bindings, 2) == "blocked")
        settings.reject = true
        check(old.commit(original, motor, off, 2) == "blocked")
        settings.reject = false
        check(old.commit(original, motor, off, 2) == "ok")
        check(settings.attempts == 3)
        let owner = FuryProfileStore(home, settings)
        let fresh = try owner.load()
        check(fresh.records.first { $0.key == keys }?.text == bindings)
        check(fresh.records.first { $0.key == motor }?.text == off)
        check(fresh.records.first { $0.key == motor }?.revision == 2)
        let on = off.replacingOccurrences(of: "false", with: "true")
        check(old.commit(original, motor, on, 3) == "blocked")
        check(owner.commit(fresh.generation, motor, on, 2) == "blocked")
        check(owner.commit(fresh.generation, motor, on, 3) == "ok")
        check(try owner.load().records.first { $0.key == motor }?.text == on)
        settings.values[motor] = settings.values[keys]
        let damaged = try owner.load()
        check(damaged.records.first { $0.key == motor }?.blocked == true)
        check(owner.commit(damaged.generation, motor, off, 4) == "blocked")
        check(owner.commit(damaged.generation, game, first, 5) == "ok")
        check(try owner.load().records.first { $0.key == keys }?.text == bindings)
    }

    static func revisions(_ home: URL) throws {
        let store = FuryProfileStore(home, Keys())
        let gen = try store.load().generation
        check(store.commit(gen, game, first, 1) == "ok")
        let file = home.appendingPathComponent("progress.kv")
        let original = try Data(contentsOf: file)
        let field = 32 + "HY1\n\(game)\n1\n{\"version\":".utf8.count
        for version in ["21", "19"] {
            var bytes = original
            bytes.replaceSubrange(field..<(field + 2), with: version.utf8)
            let digest = SHA256.hash(data: bytes.dropFirst(32))
            bytes.replaceSubrange(0..<32, with: Data(digest))
            try bytes.write(to: file)
            let loaded = try store.load()
            let future = version == "21"
            check(loaded.records.first { $0.key == game }?.blocked == future)
            check(store.commit(loaded.generation, game, next, 2) == (future ? "blocked" : "ok"))
            check(try (Data(contentsOf: file) == bytes) == future)
        }
        let live = try store.load()
        try FileManager.default.setAttributes([.posixPermissions: 0o400], ofItemAtPath: file.path)
        check(store.commit(live.generation, game, first, 3) == "blocked")
        try FileManager.default.removeItem(at: file)
        check((try? store.load()) == nil)
        check(!FileManager.default.fileExists(atPath: file.path))
    }

    static func guards(_ home: URL) throws {
        let fm = FileManager.default
        let store = FuryProfileStore(home, Keys())
        let file = home.appendingPathComponent("progress.kv")
        let gen = try store.load().generation
        check(store.commit(gen, game, first, 1) == "ok")
        var original = try Data(contentsOf: file)
        let external = home.appendingPathComponent("external")
        let writer = FuryProfileStore(external, Keys())
        let id = try writer.load().generation
        check(writer.commit(id, game, next, 1) == "ok")
        let foreign = external.appendingPathComponent("progress.kv")
        let changed = try Data(contentsOf: foreign)
        try changed.write(to: file)
        check(store.commit(gen, game, first, 10) == "blocked")
        check(try Data(contentsOf: file) == changed)
        try original.write(to: file)
        let blocked = home.appendingPathComponent("progress.kv.previous")
        try fm.createDirectory(at: blocked, withIntermediateDirectories: false)
        check(store.commit(gen, game, next, 2) == "blocked")
        check(try Data(contentsOf: file) == original)
        try fm.removeItem(at: blocked)
        try Data("unrecognized".utf8).write(to: file)
        check((try? store.load()) == nil)
        try original.write(to: file)
        check(store.commit(gen, game, next, 3) == "blocked")
        original[original.count - 2] ^= 1
        try original.write(to: file)
        check((try? store.load()) == nil)
        try fm.removeItem(at: file)
        try fm.linkItem(at: foreign, to: file)
        check((try? store.load()) == nil)
        try fm.removeItem(at: file)
        try fm.createSymbolicLink(at: file, withDestinationURL: foreign)
        check((try? store.load()) == nil)
    }

    static func quota(_ home: URL) throws {
        var calls = 0
        let store = FuryProfileStore(home, Keys()) { target, bytes in
            calls += 1
            if calls == 3 { throw POSIXError(.ENOSPC) }
            try FuryProfileStore.replace(target, bytes)
        }
        let gen = try store.load().generation
        check(store.commit(gen, game, first, 1) == "ok")
        let file = home.appendingPathComponent("progress.kv")
        let original = try Data(contentsOf: file)
        check(store.commit(gen, game, next, 2) == "quota")
        check(try Data(contentsOf: file) == original)
        check(store.commit(gen, game, next, 2) == "ok")
        check(try Data(contentsOf: file.appendingPathExtension("previous")) == original)
    }

    static func stop(_ home: URL, _ phase: String) throws {
        let store = FuryProfileStore(home, Keys()) { target, bytes in
            if target.lastPathComponent == "progress.kv" && phase == "before" { _exit(71) }
            try FuryProfileStore.replace(target, bytes)
            if target.lastPathComponent == "progress.kv" { _exit(72) }
        }
        let gen = try store.load().generation
        _ = store.commit(gen, game, next, 2)
        fatalError("Child never hit the interruption")
    }

    static func recovery(_ home: URL) throws {
        let store = FuryProfileStore(home, Keys())
        let gen = try store.load().generation
        check(store.commit(gen, game, first, 1) == "ok")
        let file = home.appendingPathComponent("progress.kv")
        let original = try Data(contentsOf: file)
        for phase in ["before", "after"] {
            let child = Process()
            child.executableURL = URL(fileURLWithPath: CommandLine.arguments[0])
            child.arguments = [home.path, phase]
            try child.run()
            child.waitUntilExit()
            check(child.terminationStatus == (phase == "before" ? 71 : 72))
            let live = try store.load().records.first { $0.key == game }
            check(live?.text == (phase == "before" ? first : next))
            check(try Data(contentsOf: file.appendingPathExtension("previous")) == original)
        }
    }

    static func main() throws {
        if CommandLine.arguments.count == 3 {
            try stop(URL(fileURLWithPath: CommandLine.arguments[1]), CommandLine.arguments[2])
            return
        }
        let fm = FileManager.default
        let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        func area(_ name: String) throws -> URL {
            let home = root.appendingPathComponent(name, isDirectory: true)
            try fm.createDirectory(at: home, withIntermediateDirectories: true)
            return home
        }
        defer { try? fm.removeItem(at: root) }
        if CommandLine.arguments.count == 2 {
            try contract(area("contract"), CommandLine.arguments[1])
        }
        try generations(area("generations"))
        try preferences(area("preferences"))
        try vibration(area("vibration"))
        try revisions(area("revisions"))
        try guards(area("guards"))
        try quota(area("quota"))
        try recovery(area("recovery"))
        print("Swift profile passed: generations, preferences, guards, quota, process restart")
    }
}
