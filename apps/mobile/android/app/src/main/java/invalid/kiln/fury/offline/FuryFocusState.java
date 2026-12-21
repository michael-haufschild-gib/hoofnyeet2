package invalid.kiln.fury.offline;

import java.util.Locale;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongPredicate;

// Main-thread state. Abandon can invalidate a queued request from the bridge thread.
final class FuryFocusState {
    enum Change { INTERRUPTION, GAIN, LOSS, ROUTE }
    private enum State { IDLE, GRANTED, DENIED, INTERRUPTED, LOST, ROUTE }

    private final AtomicLong generation = new AtomicLong();
    private State state = State.IDLE;
    private long sequence, interruptedAt, next, owner, activeTicket;

    long ticket() { return generation.get(); }
    void cancelPending() { generation.incrementAndGet(); }
    long sequence() { return sequence; }
    long interruptedAt() { return interruptedAt; }
    String state() { return state.name().toLowerCase(Locale.ROOT); }

    private boolean move(State to) {
        if (state == to) return false;
        state = to;
        sequence++;
        return true;
    }

    boolean acquire(long stamp, boolean eligible, LongPredicate open, Runnable close) {
        if (stamp != ticket() || owner != 0) return false;
        // A window obscured for one frame can retry on the next deliberate gesture.
        if (!eligible) return move(State.IDLE);
        long id = ++next;
        boolean ok = open.test(id);
        if (stamp != ticket()) {
            if (ok) close.run();
            return false;
        }
        if (ok) {
            owner = id;
            activeTicket = stamp;
        }
        return move(ok ? State.GRANTED : State.DENIED);
    }

    // A returning gain ends the interruption. Only a fresh user action can play.
    boolean signal(long id, Change change, Runnable close) {
        if (id == 0 || owner != id) return false;
        if (change == Change.GAIN && state != State.INTERRUPTED) return false;
        State to = switch (change) {
            case INTERRUPTION -> State.INTERRUPTED;
            case GAIN -> State.IDLE;
            case LOSS -> State.LOST;
            case ROUTE -> State.ROUTE;
        };
        if (state == to) return false;
        if (!generation.compareAndSet(activeTicket, activeTicket + 1)) return false;
        activeTicket++;
        boolean audible = state == State.GRANTED;
        if (to != State.INTERRUPTED) release(close);
        move(to);
        if (audible) interruptedAt = sequence;
        return true;
    }

    private void release(Runnable close) {
        if (owner == 0) return;
        owner = 0;
        close.run();
    }

    // Capacitor reports an inactive app at onStop. A shorter pause can end
    // without onStop, and a fresh grant can reach JS before the idle event.
    boolean pause(Runnable close) {
        long previous = generation.getAndIncrement();
        boolean audible = state == State.GRANTED && activeTicket == previous;
        boolean changed = abandon(close);
        if (audible) interruptedAt = sequence;
        return changed;
    }

    boolean abandon(Runnable close) {
        release(close);
        return move(State.IDLE);
    }
}
