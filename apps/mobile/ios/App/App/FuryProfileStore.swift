import CryptoKit
import Darwin
import Foundation

/// A new WebView must fence the old writer even if it creates a second plugin instance.
final class FuryProfileStore {
    private enum Key: String, CaseIterable {
        case progress = "hoof-and-yeet:fury"
        case legacy = "hoof-and-yeet:fury:v1"
        case boot = "kiln:boot"
        case keyboard = "hoof-and-yeet:fury:keyboard"
        case vibration = "hoof-and-yeet:fury:vibration"

        var preference: Bool { self == .keyboard || self == .vibration }

        var current: Int {
            switch self {
            case .progress: return 20
            case .boot, .vibration: return 1
            case .keyboard: return 2
            case .legacy: return 0
            }
        }

        // The game owns migrations. Only encodeSave's current envelope is writable.
        func supports(_ text: String?, writing: Bool) -> Bool {
            guard let text else { return self == .keyboard }
            guard self != .legacy, text.hasSuffix("}}") else { return false }
            let first = writing ? current : 1
            return (first...current).contains { text.hasPrefix("{\"version\":\($0),\"data\":{") }
        }
    }

    protocol Settings {
        func read(_ key: String) throws -> Data?
        func write(_ data: Data, for key: String) throws
    }

    struct Entry {
        let key: String
        let revision: Int
        let text: String?
        let blocked: Bool
        fileprivate let raw: Data?

        var json: [String: Any] {
            var row: [String: Any] = ["key": key, "revision": revision, "text": NSNull()]
            if let text { row["text"] = text }
            if blocked { row["blocked"] = true }
            return row
        }
    }

    struct Snapshot {
        let generation = UUID().uuidString
        let records: [Entry]
        var json: [String: Any] {
            ["generation": generation, "records": records.map(\.json)]
        }
    }

    private final class Leases: @unchecked Sendable {
        let lock = NSLock()
        var live = [String: String]()
    }

    private static let leases = Leases()
    private static let maxRevision = 9_007_199_254_740_991
    private let home: URL
    private let settings: Settings
    private let replacement: (URL, Data) throws -> Void
    private var generation: String?
    private var known = [Key: Entry]()
    private var uncertain = [Key: Data]()

    init(_ home: URL, _ settings: Settings,
         replacement: @escaping (URL, Data) throws -> Void = FuryProfileStore.replace) {
        self.home = home.standardizedFileURL
        self.settings = settings
        self.replacement = replacement
    }

    private func file(_ key: Key) -> URL {
        switch key {
        case .progress: return home.appendingPathComponent("progress.kv")
        case .legacy: return home.appendingPathComponent("legacy.kv")
        case .boot: return home.appendingPathComponent("boot.kv")
        case .keyboard, .vibration: preconditionFailure("Device setting belongs in preferences")
        }
    }

    private static func posixError() -> NSError {
        NSError(domain: NSPOSIXErrorDomain, code: Int(errno))
    }

    private static func read(_ file: URL) throws -> Data? {
        let fd = Darwin.open(file.path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK)
        if fd < 0 {
            if errno == ENOENT { return nil }
            throw posixError()
        }
        defer { Darwin.close(fd) }
        var info = stat()
        guard fstat(fd, &info) == 0, info.st_mode & S_IFMT == S_IFREG, info.st_nlink == 1 else {
            throw CocoaError(.fileReadNoPermission)
        }
        return try FileHandle(fileDescriptor: fd, closeOnDealloc: false).readToEnd() ?? Data()
    }

    // The checksum covers the key and revision too. An empty body is a keyboard tombstone.
    private func encode(_ key: Key, _ revision: Int, _ text: String?) -> Data {
        let body = Data("HY1\n\(key.rawValue)\n\(revision)\n\(text ?? "")".utf8)
        return Data(SHA256.hash(data: body)) + body
    }

    private func decode(_ key: Key, _ raw: Data?) throws -> Entry {
        guard let raw else {
            return Entry(key: key.rawValue, revision: 0, text: nil, blocked: false, raw: nil)
        }
        if key == .legacy, let text = String(data: raw, encoding: .utf8) {
            return Entry(key: key.rawValue, revision: 0, text: text, blocked: false, raw: raw)
        }
        let body = raw.dropFirst(32)
        guard Data(SHA256.hash(data: body)) == raw.prefix(32), let value = String(data: body, encoding: .utf8) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        let parts = value.split(separator: "\n", maxSplits: 3, omittingEmptySubsequences: false)
        guard parts.count == 4, parts[0] == "HY1", parts[1] == key.rawValue,
              let revision = Int(parts[2]), (1...Self.maxRevision).contains(revision) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        let text = parts[3].isEmpty ? nil : String(parts[3])
        return Entry(key: key.rawValue, revision: revision, text: text,
                     blocked: !key.supports(text, writing: false), raw: raw)
    }

    private func read(_ key: Key) throws -> Entry {
        if key.preference {
            do {
                return try decode(key, settings.read(key.rawValue))
            } catch {
                return Entry(key: key.rawValue, revision: 0, text: nil, blocked: true, raw: nil)
            }
        }
        let path = file(key)
        let bytes = try Self.read(path)
        if bytes == nil, key != .legacy, try Self.read(path.appendingPathExtension("previous")) != nil {
            throw CocoaError(.fileReadCorruptFile)
        }
        return try decode(key, bytes)
    }

    private func checkDirectory() throws {
        let attributes = try FileManager.default.attributesOfItem(atPath: home.path)
        guard attributes[.type] as? FileAttributeType == .typeDirectory else {
            throw CocoaError(.fileReadNoPermission)
        }
    }

    func load() throws -> Snapshot {
        Self.leases.lock.lock()
        defer { Self.leases.lock.unlock() }
        Self.leases.live[home.path] = nil
        known.removeAll()
        uncertain.removeAll()
        try FileManager.default.createDirectory(at: home, withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
        try checkDirectory()
        let loaded = try Snapshot(records: Key.allCases.map { key in
            let entry = try read(key)
            known[key] = entry
            return entry
        })
        generation = loaded.generation
        Self.leases.live[home.path] = loaded.generation
        return loaded
    }

    static func replace(_ target: URL, _ data: Data) throws {
        let next = target.deletingLastPathComponent().appendingPathComponent(UUID().uuidString + ".next")
        let fd = Darwin.open(next.path, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0o600)
        guard fd >= 0 else { throw posixError() }
        defer {
            Darwin.close(fd)
            Darwin.unlink(next.path)
        }
        let file = FileHandle(fileDescriptor: fd, closeOnDealloc: false)
        try file.write(contentsOf: data)
        guard fsync(fd) == 0, rename(next.path, target.path) == 0 else { throw posixError() }
    }

    private func writeFile(_ key: Key, _ old: Entry, _ raw: Data) throws {
        let path = file(key)
        if let prior = old.raw {
            let previous = path.appendingPathExtension("previous")
            let last = try decode(key, Self.read(previous))
            let manager = FileManager.default
            guard manager.isWritableFile(atPath: path.path), !last.blocked, last.revision <= old.revision,
                  last.raw == nil || manager.isWritableFile(atPath: previous.path) else {
                throw CocoaError(.fileWriteNoPermission)
            }
            try replacement(previous, prior)
            guard try Self.read(path) == prior else { throw CocoaError(.fileWriteNoPermission) }
        }
        try replacement(path, raw)
    }

    private func store(_ key: Key, _ text: String?, _ revision: Int) throws -> String {
        guard let prior = known[key], !prior.blocked, key != .legacy, (1...Self.maxRevision).contains(revision),
              key.supports(text, writing: true) else { return "blocked" }
        try checkDirectory()
        let old = try read(key)
        let pending = uncertain[key]
        guard !old.blocked, old.revision <= revision,
              old.raw == prior.raw || (pending != nil && old.raw == pending) else { return "blocked" }
        let raw = encode(key, revision, text)
        if old.revision == revision {
            guard raw == old.raw else { return "blocked" }
            if pending == nil { return "ok" }
        }
        // A failed sync may already expose our bytes. Keep that observed revision if a
        // newer retry then fails before writing, but never acknowledge it without a sync.
        known[key] = old
        uncertain[key] = raw
        if key.preference {
            try settings.write(raw, for: key.rawValue)
        } else {
            if old.revision != revision { try writeFile(key, old, raw) }
            let fd = Darwin.open(home.path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW)
            guard fd >= 0 else { throw Self.posixError() }
            defer { Darwin.close(fd) }
            guard fsync(fd) == 0 else { throw Self.posixError() }
        }
        known[key] = Entry(key: key.rawValue, revision: revision, text: text, blocked: false, raw: raw)
        uncertain[key] = nil
        return "ok"
    }

    private static func quota(_ cause: NSError) -> Bool {
        if cause.domain == NSPOSIXErrorDomain {
            return cause.code == ENOSPC || cause.code == EDQUOT
        }
        if cause.domain == NSCocoaErrorDomain && cause.code == CocoaError.fileWriteOutOfSpace.rawValue {
            return true
        }
        return (cause.userInfo[NSUnderlyingErrorKey] as? NSError).map(quota) ?? false
    }

    func commit(_ token: String, _ name: String, _ text: String?, _ revision: Int) -> String {
        Self.leases.lock.lock()
        defer { Self.leases.lock.unlock() }
        guard token == generation, token == Self.leases.live[home.path], let key = Key(rawValue: name)
        else { return "blocked" }
        do {
            return try store(key, text, revision)
        } catch {
            return Self.quota(error as NSError) ? "quota" : "blocked"
        }
    }

    static func reply(_ request: [String: Any], to store: FuryProfileStore?) -> [String: Any] {
        guard let number = request["revision"] as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID(),
              let revision = Int(exactly: number.doubleValue), (1...Self.maxRevision).contains(revision)
        else { return ["revision": 0, "status": "blocked"] }
        guard let store, let token = request["generation"] as? String, let key = request["key"] as? String,
              request["text"] is NSNull || request["text"] is String
        else { return ["revision": revision, "status": "blocked"] }
        return ["revision": revision, "status": store.commit(token, key, request["text"] as? String, revision)]
    }
}
