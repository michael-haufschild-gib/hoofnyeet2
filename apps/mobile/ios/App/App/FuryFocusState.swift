import Foundation

// Owned by the audio queue. Only the cancellation ticket crosses queues.
final class FuryFocusState {
    enum Change { case interruption, gain, loss, route }
    enum State: String { case idle, granted, denied, interrupted, lost, route }

    private let lock = NSLock()
    private var generation = 0
    private var activeTicket = 0
    private var next = 0
    private var owner = 0
    private(set) var sequence = 0
    private(set) var interruptedAt = 0
    private(set) var state = State.idle

    var ticket: Int { lock.withLock { generation } }

    @discardableResult
    func cancelPending() -> Int {
        lock.withLock {
            let previous = generation
            generation += 1
            return previous
        }
    }

    private func move(_ to: State) -> Bool {
        guard state != to else { return false }
        state = to
        sequence += 1
        return true
    }

    func acquire(_ stamp: Int, eligible: Bool, open: (Int) -> Bool, close: () -> Void) -> Bool {
        guard stamp == ticket, owner == 0 else { return false }
        guard eligible else { return move(.idle) }
        next += 1
        let ok = open(next)
        guard stamp == ticket else {
            if ok { close() }
            return false
        }
        if ok {
            owner = next
            activeTicket = stamp
        }
        return move(ok ? .granted : .denied)
    }

    // An end notification never authorizes playback. A new user action can.
    func signal(_ id: Int, _ change: Change, close: () -> Void) -> Bool {
        guard id != 0, owner == id else { return false }
        let to: State
        switch change {
        case .interruption: to = .interrupted
        case .gain:
            guard state == .interrupted else { return false }
            to = .idle
        case .loss: to = .lost
        case .route: to = .route
        }
        guard state != to else { return false }
        let current = lock.withLock {
            guard generation == activeTicket else { return false }
            generation += 1
            activeTicket = generation
            return true
        }
        guard current else { return false }
        let audible = state == .granted
        if to != .interrupted { release(close) }
        _ = move(to)
        if audible { interruptedAt = sequence }
        return true
    }

    private func release(_ close: () -> Void) {
        guard owner != 0 else { return }
        owner = 0
        close()
    }

    // A later grant can reach JS before the idle event from a brief scene change.
    func abandon(paused: Int? = nil, close: () -> Void) -> Bool {
        let audible = state == .granted && paused == activeTicket
        release(close)
        let changed = move(.idle)
        if audible { interruptedAt = sequence }
        return changed
    }
}
