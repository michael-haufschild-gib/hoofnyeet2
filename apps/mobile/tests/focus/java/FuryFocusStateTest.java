package invalid.kiln.fury.offline;

import static invalid.kiln.fury.offline.FuryFocusState.Change.*;

public final class FuryFocusStateTest {
    private final FuryFocusState focus = new FuryFocusState();
    private long lease;
    private int opens, closes;

    private static void check(boolean value) {
        if (!value) throw new AssertionError("unexpected focus transition");
    }

    private void expect(long sequence, String state, long interruptedAt) {
        check(focus.sequence() == sequence && focus.state().equals(state));
        check(focus.interruptedAt() == interruptedAt);
    }

    private void close() {
        check(lease != 0);
        lease = 0;
        closes++;
    }

    private boolean open(long id) {
        check(lease == 0);
        lease = id;
        opens++;
        return true;
    }

    private boolean acquire() {
        return focus.acquire(focus.ticket(), true, this::open, this::close);
    }

    private void exercise() {
        expect(0, "idle", 0);
        check(!focus.signal(0, ROUTE, this::close));
        check(!focus.acquire(focus.ticket(), false, this::open, this::close));
        expect(0, "idle", 0);
        check(focus.acquire(focus.ticket(), true, id -> false, this::close));
        check(!focus.acquire(focus.ticket(), true, id -> false, this::close));
        expect(1, "denied", 0);
        check(opens == 0 && closes == 0);
        check(acquire() && !acquire());
        long first = lease;
        expect(2, "granted", 0);
        check(!focus.signal(first, GAIN, this::close));
        check(focus.signal(first, INTERRUPTION, this::close));
        check(!focus.signal(first, INTERRUPTION, this::close) && !acquire());
        expect(3, "interrupted", 3);
        check(opens == 1 && closes == 0);
        check(focus.signal(first, GAIN, this::close));
        expect(4, "idle", 3);
        check(opens == 1 && closes == 1);

        check(acquire());
        long queued = focus.ticket();
        check(focus.signal(lease, ROUTE, this::close));
        check(!focus.acquire(queued, true, this::open, this::close));
        expect(6, "route", 6);
        check(acquire());
        check(!focus.signal(first, LOSS, this::close));
        expect(7, "granted", 6);
        check(focus.signal(lease, INTERRUPTION, this::close));
        check(focus.signal(lease, LOSS, this::close));
        expect(9, "lost", 8);
        check(acquire());
        check(focus.signal(lease, LOSS, this::close));
        expect(11, "lost", 11);

        check(acquire());
        long suspended = lease;
        check(focus.signal(suspended, INTERRUPTION, this::close));
        focus.cancelPending();
        check(focus.abandon(this::close));
        check(!focus.abandon(this::close));
        expect(14, "idle", 13);
        check(!focus.signal(suspended, GAIN, this::close));
        check(!focus.acquire(focus.ticket(), true, id -> {
            focus.cancelPending();
            return open(id);
        }, this::close));
        expect(14, "idle", 13);
        check(opens == 6 && closes == 6);

        // A queued unplug must not pause a player who already muted.
        check(acquire());
        focus.cancelPending();
        check(!focus.signal(lease, ROUTE, this::close));
        check(focus.abandon(this::close));
        expect(16, "idle", 13);
        check(opens == 7 && closes == 7);
    }

    private void foreground() {
        // Android can pause and resume without onStop or a focus-gain callback.
        check(acquire());
        long first = lease;
        long pending = focus.ticket();
        check(focus.pause(this::close));
        expect(18, "idle", 18);
        check(!focus.acquire(pending, true, this::open, this::close));
        check(!focus.acquire(focus.ticket(), false, this::open, this::close));
        check(!focus.signal(first, GAIN, this::close));
        check(acquire());
        check(!focus.signal(first, ROUTE, this::close));
        expect(19, "granted", 18);

        long detached = lease;
        check(focus.signal(detached, ROUTE, this::close));
        check(!focus.signal(detached, GAIN, this::close));
        expect(20, "route", 20);
        check(acquire());
        long interrupted = lease;
        check(focus.signal(interrupted, INTERRUPTION, this::close));
        check(focus.pause(this::close));
        check(!focus.pause(this::close));
        expect(23, "idle", 22);
        check(acquire());
        check(!focus.signal(interrupted, GAIN, this::close));
        expect(24, "granted", 22);

        // A manual mute already withdrew authorization before the pause arrived.
        focus.cancelPending();
        check(focus.pause(this::close));
        check(!focus.abandon(this::close));
        expect(25, "idle", 22);
        check(opens == 11 && closes == 11);
    }

    public static void main(String[] args) {
        FuryFocusStateTest test = new FuryFocusStateTest();
        test.exercise();
        test.foreground();
        System.out.println("Android focus ownership and interruption ordering passed");
    }
}
