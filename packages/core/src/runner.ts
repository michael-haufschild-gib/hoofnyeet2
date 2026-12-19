/**
 * The fixed-step Runner: steps a SimDef on a ClockPort, stamps inputs onto
 * ticks, skips or pauses on stalls (or plays on through them), and says
 * where between two ticks to draw (design §3.1, Runner.frame rules 1-5).
 */

import { InputQueue } from './inputs.ts';
import type { InputLogWriter } from './log.ts';
import {
  type ClockPort,
  DEFAULT_STALL,
  type FrameContext,
  type FrameResult,
  type PauseReason,
  type SimDef,
  type StallPolicy,
  type TickHandler,
} from './sim.ts';

/** How a Runner keeps time, handles stalls and records what it applies. */
export interface RunnerOptions<A> {
  readonly clock: ClockPort;
  /**
   * Default DEFAULT_STALL. 'play-on', for a game that answers every press:
   * a gap over DEFAULT_STALL.rebaseS is skipped (the clock rebased) but
   * never pauses the run, however long or frequent, and each input stamped
   * in it lands on the first tick after it instead of being dropped.
   */
  readonly stall?: StallPolicy | 'play-on';
  /** Told every action applied and every tick stepped (an InputLogRecorder). */
  readonly log?: InputLogWriter<A>;
}

/** The Runner's own, writable copies of what a frame returns. */
type Writable<T> = { -readonly [K in keyof T]: T[K] };

const NOT_PAUSED: readonly PauseReason[] = Object.freeze([]);

/** Empties a reused list without trimming its storage, so refilling it allocates nothing. */
function empty(list: unknown[]): void {
  while (list.length > 0) list.pop();
}

/** What a skipped gap does: 'skip' (the StallPolicy's drops and pauses) or 'play-on'. */
type GapMode = 'skip' | 'play-on';

/** Throws unless `hz` and `policy` describe a runnable sim and stall policy. */
function assertRunnable(hz: number, policy: StallPolicy): void {
  if (!Number.isSafeInteger(hz) || hz <= 0)
    throw new RangeError(
      `[AGENT FIX]: SimDef.hz is ${hz}; it must be a positive whole number of ticks per second.`,
    );
  const { rebaseS, pauseS, stalls, windowS } = policy;
  if (!(rebaseS > 0 && pauseS >= rebaseS && windowS >= 0))
    throw new RangeError(
      `[AGENT FIX]: StallPolicy needs 0 < rebaseS <= pauseS and windowS >= 0 (got ${rebaseS}, ${pauseS}, ${windowS}).`,
    );
  if (!Number.isSafeInteger(stalls) || stalls < 1)
    throw new RangeError(
      `[AGENT FIX]: StallPolicy.stalls is ${stalls}; it must be a whole number of at least 1.`,
    );
}

/**
 * Drives one run. Each frame() (rules 1-5 of design §3.1):
 * 1. now = the clock, never below the last frame's; gap = now - tick / hz.
 * 2. Paused: nothing steps. A gap over `pauseS`, or the `stalls`-th skip
 *    within `windowS`, pauses ('stall'). A gap over `rebaseS` is skipped:
 *    the clock is rebased to tick / hz and inputs stamped in the skipped span
 *    are dropped. With stall 'play-on' no gap pauses, and the drop floor
 *    moves back with the clock, so inputs stamped in the span are kept and
 *    land on the next tick. Otherwise the target is floor(now * hz).
 * 3. Queued inputs get their ticks: t = clock.at(eventMs), or now of the
 *    first frame that sees an untimed command (its tick then stays fixed);
 *    tick = max(tick + 1, ceil(t * hz)); ticks past the target wait.
 * 4. Each tick up to the target applies its actions in (tick, arrival) order
 *    (logged as applied), steps the sim, then calls onTick.
 * 5. renderTime = clamp(now, tick / hz, sim.time(s) + 1 / hz) and
 *    alpha = clamp((renderTime - tick / hz) * hz, 0, 1).
 *
 * Input while paused is dropped, as is everything queued when the run
 * pauses, and the gesture that resumes it is consumed: inputs stamped before
 * the resume never land. The constructor rebases the clock to 0, the time of
 * tick 0, so the gesture that started the run is consumed the same way.
 * Every drop is counted in `dropped`. The drop floor is a clock time, the
 * last rebase point, so taps stamped while a clock that slewed back reads
 * below it are dropped as well (ClockPort.now). frame() reuses its result
 * object and allocates nothing.
 */
export class Runner<S, A, E extends { readonly type: string }> {
  private readonly sim: SimDef<S, A, E, never>;
  private readonly s: S;
  private readonly hz: number;
  private readonly clock: ClockPort;
  private readonly policy: StallPolicy;
  private readonly gaps: GapMode;
  private readonly writer: InputLogWriter<A> | null;
  private readonly queue = new InputQueue<A>();
  private readonly batch: A[] = [];
  private readonly out: E[] = [];
  private readonly ctx: Writable<FrameContext>;
  private readonly result: Writable<FrameResult>;
  /** Sim times of the latest skips, a ring of `stalls - 1` slots. */
  private readonly skips: Float64Array;
  private skipCount = 0;
  private pauseReasons: readonly PauseReason[] = NOT_PAUSED;
  private ticks = 0;
  private lastNow = 0;
  /** The last rebase point: timed inputs at or before this clock time are dropped. */
  private floorS = -Number.MAX_VALUE;
  private droppedCount = 0;

  constructor(sim: SimDef<S, A, E, never>, s: S, o: RunnerOptions<A>) {
    const stall = o.stall ?? DEFAULT_STALL;
    this.policy = stall === 'play-on' ? DEFAULT_STALL : stall;
    this.gaps = stall === 'play-on' ? 'play-on' : 'skip';
    assertRunnable(sim.hz, this.policy);
    this.sim = sim;
    this.s = s;
    this.hz = sim.hz;
    this.clock = o.clock;
    this.writer = o.log ?? null;
    this.skips = new Float64Array(Math.max(1, this.policy.stalls - 1));
    this.ctx = { tick: 0, hz: sim.hz, alpha: 0, simTime: 0, renderTime: 0 };
    this.result = { stepped: 0, stall: 'none', ctx: this.ctx };
    this.rebase(0);
    this.measure();
  }

  /** The sim state the Runner steps. */
  get state(): S {
    return this.s;
  }

  /** Ticks stepped so far. */
  get tick(): number {
    return this.ticks;
  }

  /** Inputs dropped so far: given while paused, queued at a pause, or stamped in a skipped span. */
  get dropped(): number {
    return this.droppedCount;
  }

  /** Inputs queued and waiting for their tick. */
  get pending(): number {
    return this.queue.size;
  }

  /**
   * Stamped presses already made but waiting for the next tick at the end
   * of frame(). A view may anticipate them without applying or logging
   * anything. Read only until the next frame or pause. Commands, future
   * stamps and discarded presses never appear.
   */
  get preview(): readonly A[] {
    return this.queue.preview;
  }

  /** Why the run is paused; empty while it runs. */
  get reasons(): readonly PauseReason[] {
    return this.pauseReasons;
  }

  /** True while any pause reason holds. */
  get paused(): boolean {
    return this.pauseReasons.length > 0;
  }

  /**
   * Queues `action` from an input event stamped `eventMs` (Event.timeStamp),
   * or null for an untimed UI command, which lands at the clock's time when
   * the next frame resolves it. Dropped while paused. Input given during a
   * frame (from onTick) is resolved by the next frame.
   */
  input(action: A, eventMs: number | null): void {
    if (eventMs !== null && !Number.isFinite(eventMs))
      throw new RangeError(
        `[AGENT FIX]: input eventMs is ${eventMs}; pass the event's timeStamp, or null for an untimed command.`,
      );
    if (this.paused) this.droppedCount += 1;
    else this.queue.push(action, eventMs);
  }

  /**
   * Pauses for `reason` (reasons add up; one resume() clears them all) and
   * drops every queued input. The picture holds at the last frame's time,
   * or, when called from onTick, at the tick it paused on.
   */
  pause(reason: PauseReason): void {
    if (!this.pauseReasons.includes(reason))
      this.pauseReasons = Object.freeze([...this.pauseReasons, reason]);
    this.droppedCount += this.queue.clear();
  }

  /**
   * Resumes from the instant the run froze: the clock is rebased to the
   * held time, the paused span is skipped, and inputs stamped before now
   * (the resuming gesture among them) are dropped when they arrive.
   * An optional action clears any holds the sim still owns on its first
   * resumed tick. This is recorded like every other applied command.
   */
  resume(cancel?: A): void {
    if (!this.paused) return;
    this.pauseReasons = NOT_PAUSED;
    this.skipCount = 0;
    this.rebase(this.lastNow);
    if (cancel !== undefined) this.queue.onResume(cancel, this.ticks + 1);
  }

  /**
   * Steps the sim up to the clock (rules 1-5 in the class doc), calling
   * `onTick` after each tick. The result is reused by the next frame.
   * @hot
   */
  frame(onTick: TickHandler<S, E>): FrameResult {
    this.result.stepped = 0;
    this.result.stall = 'none';
    if (!this.paused) this.advance(onTick);
    this.measure();
    return this.result;
  }

  /**
   * Rules 1-4 for a running sim.
   * @hot
   */
  private advance(onTick: TickHandler<S, E>): void {
    const now = Math.max(this.clock.now(), this.lastNow);
    const stall = this.stallOf(now - this.ticks / this.hz);
    this.result.stall = stall;
    if (stall === 'paused') {
      this.pause('stall');
      return;
    }
    if (stall === 'rebased') this.skipGap();
    else this.lastNow = now;
    if (this.queue.size > 0)
      this.droppedCount += this.queue.resolve(
        this.clock,
        this.ticks,
        this.hz,
        this.lastNow,
        this.floorS,
      );
    this.stepTo(Math.floor(this.lastNow * this.hz), onTick);
    // Paused from onTick: the run froze at this tick, so resume() starts there.
    if (this.paused) this.lastNow = this.ticks / this.hz;
  }

  /**
   * What the stall policy does about a gap of `gap` seconds.
   * @hot
   */
  private stallOf(gap: number): FrameResult['stall'] {
    if (gap <= this.policy.rebaseS) return 'none';
    if (this.gaps === 'play-on') return 'rebased';
    if (gap > this.policy.pauseS) return 'paused';
    return this.skip() ? 'paused' : 'rebased';
  }

  /**
   * Rebases the clock to the last tick. Playing on, the drop floor moves
   * back as far as the clock does, so it still marks the same instant and
   * inputs stamped since then resolve to the next tick.
   * @hot
   */
  private skipGap(): void {
    const simS = this.ticks / this.hz;
    const back = this.clock.now() - simS;
    const floor = this.floorS - back;
    this.rebase(simS);
    if (this.gaps === 'play-on') this.floorS = floor;
  }

  /**
   * Counts a skip at the current sim time; true when it is the `stalls`-th
   * within `windowS`, which pauses instead.
   * @hot
   */
  private skip(): boolean {
    const at = this.ticks / this.hz;
    const slots = this.policy.stalls - 1;
    let recent = 0;
    for (let i = 0; i < Math.min(this.skipCount, slots); i += 1)
      if (at - (this.skips[i] ?? 0) <= this.policy.windowS) recent += 1;
    if (recent + 1 >= this.policy.stalls) return true;
    this.skips[this.skipCount % slots] = at;
    this.skipCount += 1;
    return false;
  }

  /** Moves the clock to `simS`: everything stamped up to it is in a skipped span. */
  private rebase(simS: number): void {
    this.clock.rebase(simS);
    this.lastNow = simS;
    this.floorS = simS;
  }

  /**
   * Rule 4: applies, steps and reports each tick up to `target`.
   * @hot
   */
  private stepTo(target: number, onTick: TickHandler<S, E>): void {
    const { sim, s, out, batch, writer } = this;
    for (let inFrame = 0; this.ticks < target && !this.paused; inFrame += 1) {
      const tick = this.ticks + 1;
      empty(batch);
      if (this.queue.size > 0) this.queue.take(tick, batch, writer);
      empty(out);
      sim.step(s, batch, out);
      this.ticks = tick;
      writer?.stepped(tick, s, out);
      onTick(tick, out, s, inFrame);
      this.result.stepped = inFrame + 1;
    }
    if (this.queue.size > 0) this.queue.compact();
  }

  /**
   * Rule 5: fills the frame context from the held clock reading.
   * @hot
   */
  private measure(): void {
    const base = this.ticks / this.hz;
    const simTime = this.sim.time(this.s);
    const renderTime = Math.min(
      Math.max(this.lastNow, base),
      simTime + 1 / this.hz,
    );
    const ctx = this.ctx;
    ctx.tick = this.ticks;
    ctx.simTime = simTime;
    ctx.renderTime = renderTime;
    ctx.alpha = Math.min(Math.max((renderTime - base) * this.hz, 0), 1);
  }
}
