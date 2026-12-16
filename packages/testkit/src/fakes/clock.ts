/**
 * ManualClock: the test double of @kiln/core's ClockPort. Time moves only
 * when a test says so, so Runner timing is exact and repeatable.
 */

/**
 * A clock a test drives by hand, shaped like @kiln/core#ClockPort. It models
 * a device clock over a wall clock: `ms` is the wall time input events are
 * stamped with (like performance.now()), and now() and at() map wall time
 * onto clock seconds. advance() moves the wall time, set() jumps the clock
 * (a device clock slewing or re-anchoring), stop() and start() freeze and
 * release it (a suspended audio context: wall time goes on, clock time
 * does not). Every rebase is recorded in `rebases`.
 */
export class ManualClock {
  /** The wall time in ms; stamp test input events with it. */
  ms: number;
  /** Every rebase target, oldest first. */
  readonly rebases: number[] = [];
  private stopped = false;
  /** Clock seconds at the anchor. */
  private anchorS = 0;
  /** Wall ms at the anchor. */
  private anchorMs: number;

  /** A running clock reading 0 at wall time `startMs`. */
  constructor(startMs = 0) {
    this.ms = startMs;
    this.anchorMs = startMs;
  }

  /** False between stop() and start(). */
  get running(): boolean {
    return !this.stopped;
  }

  /** Clock seconds now. */
  now(): number {
    return this.stopped
      ? this.anchorS
      : this.anchorS + (this.ms - this.anchorMs) / 1000;
  }

  /** The clock time of an event stamped `eventMs` on the wall clock. */
  at(eventMs: number): number {
    return this.anchorS + (eventMs - this.anchorMs) / 1000;
  }

  /** From here on, now() reads `simS` where it read now. */
  rebase(simS: number): void {
    this.rebases.push(simS);
    this.anchorS = simS;
    this.anchorMs = this.ms;
  }

  /** Moves the wall time on by `s` seconds (never back). */
  advance(s: number): void {
    if (!(s >= 0))
      throw new RangeError(
        `[AGENT FIX]: ManualClock.advance(${s}): wall time only moves forward; use set() to make the clock jump back.`,
      );
    this.ms += s * 1000;
  }

  /** Makes now() read `t`, as a clock that slews or re-anchors does; at() moves with it. */
  set(t: number): void {
    this.anchorS = t;
    this.anchorMs = this.ms;
  }

  /** Freezes the clock at its current reading while wall time goes on. */
  stop(): void {
    if (this.stopped) return;
    this.anchorS = this.now();
    this.anchorMs = this.ms;
    this.stopped = true;
  }

  /** Lets the clock run again from where it was frozen. */
  start(): void {
    if (!this.stopped) return;
    this.anchorMs = this.ms;
    this.stopped = false;
  }
}
