let focus = FuryFocusState()
var lease = 0
var opens = 0
var closes = 0

func expect(_ sequence: Int, _ state: String, _ interruptedAt: Int) {
    precondition(focus.sequence == sequence && focus.state.rawValue == state)
    precondition(focus.interruptedAt == interruptedAt)
}

func close() {
    precondition(lease != 0)
    lease = 0
    closes += 1
}

func open(_ id: Int) -> Bool {
    precondition(lease == 0)
    lease = id
    opens += 1
    return true
}

func acquire() -> Bool {
    focus.acquire(focus.ticket, eligible: true, open: open, close: close)
}

expect(0, "idle", 0)
precondition(!focus.signal(0, .route, close: close))
precondition(!focus.acquire(focus.ticket, eligible: false, open: open, close: close))
expect(0, "idle", 0)
precondition(focus.acquire(focus.ticket, eligible: true, open: { _ in false }, close: close))
precondition(!focus.acquire(focus.ticket, eligible: true, open: { _ in false }, close: close))
expect(1, "denied", 0)
precondition(opens == 0 && closes == 0)
precondition(acquire() && !acquire())
let first = lease
expect(2, "granted", 0)
precondition(!focus.signal(first, .gain, close: close))
precondition(focus.signal(first, .interruption, close: close))
precondition(!focus.signal(first, .interruption, close: close) && !acquire())
expect(3, "interrupted", 3)
precondition(opens == 1 && closes == 0)
precondition(focus.signal(first, .gain, close: close))
expect(4, "idle", 3)
precondition(opens == 1 && closes == 1)

precondition(acquire())
let queued = focus.ticket
precondition(focus.signal(lease, .route, close: close))
precondition(!focus.acquire(queued, eligible: true, open: open, close: close))
expect(6, "route", 6)
precondition(acquire())
precondition(!focus.signal(first, .loss, close: close))
expect(7, "granted", 6)
precondition(focus.signal(lease, .interruption, close: close))
precondition(focus.signal(lease, .loss, close: close))
expect(9, "lost", 8)
precondition(acquire())
precondition(focus.signal(lease, .loss, close: close))
expect(11, "lost", 11)

precondition(acquire())
let suspended = lease
precondition(focus.signal(suspended, .interruption, close: close))
focus.cancelPending()
precondition(focus.abandon(close: close))
precondition(!focus.abandon(close: close))
expect(14, "idle", 13)
precondition(!focus.signal(suspended, .gain, close: close))
precondition(!focus.acquire(focus.ticket, eligible: true, open: {
    focus.cancelPending()
    return open($0)
}, close: close))
expect(14, "idle", 13)
precondition(opens == 6 && closes == 6)

// Muting invalidates callbacks even before the session queue drains its release.
precondition(acquire())
focus.cancelPending()
precondition(!focus.signal(lease, .route, close: close))
precondition(focus.abandon(close: close))
expect(16, "idle", 13)
precondition(opens == 7 && closes == 7)

func pause() -> Bool {
    let stamp = focus.cancelPending()
    return focus.abandon(paused: stamp, close: close)
}

// Resigning active need not produce an interruption-end notification.
precondition(acquire())
let visible = lease
let pending = focus.ticket
precondition(pause())
expect(18, "idle", 18)
precondition(!focus.acquire(pending, eligible: true, open: open, close: close))
precondition(!focus.acquire(focus.ticket, eligible: false, open: open, close: close))
precondition(!focus.signal(visible, .gain, close: close))
precondition(acquire())
precondition(!focus.signal(visible, .route, close: close))
expect(19, "granted", 18)

let detached = lease
precondition(focus.signal(detached, .route, close: close))
precondition(!focus.signal(detached, .gain, close: close))
expect(20, "route", 20)
precondition(acquire())
let interrupted = lease
precondition(focus.signal(interrupted, .interruption, close: close))
precondition(pause())
precondition(!pause())
expect(23, "idle", 22)
precondition(acquire())
precondition(!focus.signal(interrupted, .gain, close: close))
expect(24, "granted", 22)

// A manual mute already withdrew authorization before the scene resigned.
focus.cancelPending()
precondition(pause())
precondition(!focus.abandon(close: close))
expect(25, "idle", 22)
precondition(opens == 11 && closes == 11)
print("iOS focus ownership and interruption ordering passed")
