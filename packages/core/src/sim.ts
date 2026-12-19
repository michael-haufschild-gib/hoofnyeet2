/**
 * The contracts between a game's simulation and the Runner that drives it:
 * the sim definition, the clock it runs on, why a run pauses, and when a
 * slow frame is skipped instead of caught up.
 */

import type { HashOptions } from './hash.ts';

/**
 * A game's id, lowercase, as InputLog headers, save keys and URLs spell it
 * (`'fury'`).
 */
export type GameId = Lowercase<string>;

/** What a sim summary holds: counts, labels and lists of numbers. */
export type SummaryValue = number | string | readonly number[];

/** A tick and an event raised during it (tick 0 holds create's events). */
export type TickEvent<E> = readonly [tick: number, event: E];

/**
 * A deterministic simulation: state is plain JSON data, a pure function of
 * the options and the actions applied at each tick. The Runner steps it live
 * and `replay` steps it from an InputLog, so both reach the same state.
 */
export interface SimDef<S, A, E extends { readonly type: string }, O> {
  /** The game this sim belongs to; InputLog headers record it. */
  readonly id: GameId;
  /** Bumped for every deliberate outcome change; goldens record it. */
  readonly rules: number;
  /** Ticks per second (Fury: 120). */
  readonly hz: number;
  /**
   * How InputLog checks hash state and events. Default `nonFinite: 'throw'`;
   * Fury hashes 'legacy' while its state still holds Infinity.
   */
  readonly hash?: HashOptions;
  /** A fresh state for `o`; the events it raises go to `out` as tick 0's. */
  create(o: O, out: E[]): S;
  /**
   * Applies `actions` in order, then advances one tick; events go to `out`.
   * The Runner reuses both lists every tick: read them, never keep them.
   */
  step(s: S, actions: readonly A[], out: E[]): void;
  /**
   * Sim seconds: tick / hz while the sim runs, frozen while it is frozen
   * (Fury: dead). The Runner never draws more than one tick past it.
   */
  time(s: S): number;
  /** The run's fingerprint for goldens, folded from the final state and every event. */
  summary(
    s: S,
    events: readonly TickEvent<E>[],
  ): Readonly<Record<string, SummaryValue>>;
}

/**
 * Where sim time comes from (the audio clock, or performance.now). Seconds,
 * on the sim's time line once the Runner has rebased it.
 */
export interface ClockPort {
  /**
   * Seconds now. It should never go back; the Runner holds its own reading
   * at the highest value seen, so a clock that slews back stalls the sim
   * instead of rewinding it. The Runner drops a tap whose at() is at or
   * before the last rebase point, so while a clock that slewed back reads
   * below that point, taps stamped then are dropped too.
   */
  now(): number;
  /** The clock time of an input event stamped `eventMs` (DOM Event.timeStamp). */
  at(eventMs: number): number;
  /**
   * False while time stands still (audio not yet unlocked, or suspended), when
   * now() does not advance. The Runner needs no more than that; the host reads
   * it to decide when to pause.
   */
  readonly running: boolean;
  /** From here on, now() reads `simS` where it read now; at() moves with it. */
  rebase(simS: number): void;
}

/** Why a run is paused. Only a loading hold can end without a gesture. */
export type PauseReason =
  | 'user'
  | 'loading'
  | 'hidden'
  | 'blur'
  | 'stall'
  | 'audio-interrupted'
  | 'context-lost';

/** When the Runner skips a slow frame's time, and when it gives up and pauses. */
export interface StallPolicy {
  /** A gap above this many seconds is skipped (the clock rebased), not caught up. */
  readonly rebaseS: number;
  /** A gap above this many seconds pauses the run ('stall'). */
  readonly pauseS: number;
  /** This many skips within `windowS` pause the run too. */
  readonly stalls: number;
  /** Sim seconds the skip count looks back. */
  readonly windowS: number;
}

/**
 * The stall policy of design §3.1: skip gaps over 0.25 s (so a frame never
 * catches up more than 0.25 s: 30 ticks at 120 Hz), pause on a gap over 1 s
 * or on the third skip within 10 s.
 */
export const DEFAULT_STALL: StallPolicy = Object.freeze({
  rebaseS: 0.25,
  pauseS: 1,
  stalls: 3,
  windowS: 10,
});

/**
 * Where a frame stands, for presenters: the tick the sim reached, alpha in
 * [0, 1] toward the next tick, the sim's own time, and renderTime, the
 * instant to draw: the clock, clamped to [tick / hz, simTime + 1 / hz].
 */
export interface FrameContext {
  readonly tick: number;
  readonly hz: number;
  readonly alpha: number;
  readonly simTime: number;
  readonly renderTime: number;
}

/**
 * What one Runner frame did: ticks stepped, and whether the stall policy
 * skipped time ('rebased') or paused the run ('paused') this frame.
 */
export interface FrameResult {
  readonly stepped: number;
  readonly stall: 'none' | 'rebased' | 'paused';
  readonly ctx: FrameContext;
}

/**
 * Called after each tick a frame steps: the tick number, the events it
 * raised (a reused list: read it during the call, never keep it), the
 * state, and the tick's index within this frame.
 */
export type TickHandler<S, E> = (
  tick: number,
  events: readonly E[],
  s: S,
  inFrame: number,
) => void;
