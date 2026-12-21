import type { FramePort, Json } from '../../../packages/core/src/index';
import type { KilnHandle, Run } from '../../../packages/host/src/index';
import type {
  Platform,
  PlatformInput,
} from '../../../packages/platform/src/index';
import { FURY_CHORDS } from './input';
import type { FootAction, FootOverlap } from './sim/types/footwork';
import type { FuryTypes } from './game';
import type { FuryState } from './sim/types/types';
import { STEP } from './sim/tuning';
import type { FuryArt } from './view/art';
import type { Layout } from './view/stage';
import type { FuryKit } from './view/context';

const HZ = Math.round(1 / STEP);

/** A physical press, a release or a complete solo tap from a recorded run. */
export type FuryTap = FootAction;

/** Ordered taps, each applied at the tick it names. */
export type FuryTaps = readonly (readonly [tick: number, tap: FuryTap])[];

/**
 * DEV and e2e: the page's frames, held still until `release`. While held,
 * time moves only by `step`, which runs the host's frame there, so a run
 * plays tick by tick from what the debug handle presses alone; after
 * `release` the page's frames run it, its time carried on from the held.
 */
export class HeldFrames implements FramePort {
  private readonly page: FramePort;
  private readonly listeners = new Set<(ms: number) => void>();
  private held = true;
  private heldMs: number;
  /** Page ms less held ms, once released. */
  private offset = 0;

  /** Frames held at `page`'s time now. */
  constructor(page: FramePort) {
    this.page = page;
    this.heldMs = page.now();
  }

  now(): number {
    return this.held ? this.heldMs : this.page.now() - this.offset;
  }

  /** True until the page takes over from seekTick. */
  get holding() {
    return this.held;
  }

  /** Stamp the untimed choice now before stepping to its tick. */
  settleChoice() {
    this.step(this.heldMs);
    this.step(this.heldMs + 1000 / HZ);
  }

  onFrame(fn: (ms: number) => void): () => void {
    this.listeners.add(fn);
    const off = this.page.onFrame((ms) => {
      if (!this.held) fn(ms - this.offset);
    });
    return () => {
      off();
      this.listeners.delete(fn);
    };
  }

  /** While held: moves time to `ms` and runs one frame there. */
  step(ms: number): void {
    if (!this.held) return;
    this.heldMs = ms;
    for (const fn of this.listeners) fn(ms);
  }

  /** Hands the frames back to the page. */
  release(): void {
    if (!this.held) return;
    this.offset = this.page.now() - this.heldMs;
    this.held = false;
  }

  /**
   * A press at page time `eventMs` on this clock: while held, just after
   * the held time, so it lands on the next tick a step reaches.
   */
  stamp(eventMs: number): number {
    return this.held ? this.heldMs + 1 : eventMs - this.offset;
  }
}

/** `input` with its presses stamped on `frames`. */
function heldInput(input: PlatformInput, frames: HeldFrames): PlatformInput {
  return {
    bind: (map) => input.bind(map),
    onGesture: (fn) => input.onGesture(fn),
    onAction: (fn) =>
      input.onAction((action: Json, eventMs) =>
        fn(action, frames.stamp(eventMs)),
      ),
    onPause: (fn) => input.onPause(fn),
    onPad: (fn) => input.onPad(fn),
    handoffPad: () => input.handoffPad(),
  };
}

/** DEV and e2e: `page` with its frames held for seekTick (HeldFrames). */
export function holdPlatform(page: Platform): Platform {
  const frames = new HeldFrames(page.frames);
  return { ...page, frames, input: heldInput(page.input, frames) };
}

/** What DEV and e2e builds add to window.__kiln for Fury. */
export interface FuryDebug {
  /**
   * Plays a run held at its start (HeldFrames) on to `tick`, or to a death
   * or the perk screen, in 1/60 s frames of two steps, each of `taps`
   * landing on its own tick, and waits for the views' loads between frames.
   * The pixels follow from the taps alone.
   */
  seekTick(tick: number, taps?: FuryTaps): Promise<void>;
  /** Puts a held run on the page's frames, as a production build plays it. */
  release(): void;
  /** Fetches every world's art, every sound and every track. */
  preloadAll(): Promise<void>;
  /** Settles once every load the level on screen has started has finished. */
  assetsIdle(): Promise<void>;
  /** How the level on screen maps onto the canvas; null before it starts. */
  layout(): Layout | null;
  /** Seconds the music was ahead of the run at the last running frame (FuryMusic.drift); null before the level's first. */
  musicDrift(): number | null;
  /** The run's pictures, whose collection by Pixi the soak spec watches. */
  readonly art: FuryArt;
}

/** Runs out of a seek: dead, or waiting on the perk screen. */
function stopped(s: FuryState) {
  return s.phase === 'dead' || s.phase === 'pick';
}

// JSON round trips lose identity. The host accepts only objects from the live action map.
function pair(tap: FootOverlap) {
  for (const [, , chord] of FURY_CHORDS.pairs) {
    if (typeof chord !== 'object' || !('held' in chord)) continue;
    if (tap.key === chord.key && tap.held === chord.held) return chord;
  }
  throw new Error('Unknown pair in held run');
}

/** Moves a held run on frame by frame (FuryDebug.seekTick). */
class Seeker {
  private readonly handle: KilnHandle;
  private readonly run: Run<FuryTypes>;
  private readonly kit: FuryKit;
  private readonly frames: FramePort;
  /** The held ms at tick 0 of the level being sought, and that level's state. */
  private zero: { at: number; state: FuryState | null };

  constructor(
    handle: KilnHandle,
    run: Run<FuryTypes>,
    kit: FuryKit,
    frames: FramePort,
  ) {
    this.handle = handle;
    this.run = run;
    this.kit = kit;
    this.frames = frames;
    this.zero = { at: frames.now(), state: null };
  }

  async seek(tick: number, taps: FuryTaps): Promise<void> {
    const frames = this.frames;
    if (!(frames instanceof HeldFrames) || !frames.holding)
      throw new Error('seekTick needs a held run: boot with { hold: true }');
    let s = this.state();
    while (s !== null && s.step < tick && !stopped(s)) {
      this.requireRunning(frames);
      // A level not seen before stands at its tick 0: held time has not moved since it began.
      if (this.zero.state !== s) this.zero = { at: frames.now(), state: s };
      const from = s.step;
      const target = Math.min(tick, from + 2);
      this.pressDue(taps, from, target);
      frames.step(this.msAt(target + 0.5));
      await this.kit.session?.assetsIdle();
      s = this.state();
      if (s && s.step === from && !stopped(s))
        throw new Error('seekTick stalled at step ' + from);
    }
  }

  private requireRunning(frames: HeldFrames) {
    const status = this.run.status.get();
    if (status.kind !== 'running' || !frames.holding)
      throw new Error('seekTick needs a held run, status ' + status.kind);
  }

  private state(): FuryState | null {
    return this.run.ui.get()?.state ?? null;
  }

  /** The held ms `ticks` into the level being sought. */
  private msAt(ticks: number): number {
    return this.zero.at + (ticks * 1000) / HZ;
  }

  /** Held frames land halfway through a tick. Clear the resume floor even for the very next tap. */
  private pressDue(taps: FuryTaps, from: number, to: number): void {
    for (const [at, tap] of taps) {
      if (at <= from || at > to) continue;
      const ms = this.msAt(at - 0.25);
      if (tap === 'S') {
        this.handle.press('sDown', ms);
        this.handle.press('sUp', ms);
      } else this.handle.press(typeof tap === 'object' ? pair(tap) : tap, ms);
    }
  }
}

/** Settles once every load the level on screen has started has finished. */
async function idle(kit: FuryKit): Promise<void> {
  await kit.session?.assetsIdle();
}

/**
 * Fury's debug handle for `run`, pressing through `handle` (the host's
 * window.__kiln) and seeking on `frames` when the page holds them.
 */
export function furyDebug(
  handle: KilnHandle,
  run: Run<FuryTypes>,
  kit: FuryKit,
  frames: FramePort,
): FuryDebug {
  const seeker = new Seeker(handle, run, kit, frames);
  return {
    seekTick: (tick, taps = []) => seeker.seek(tick, taps),
    release: () => {
      if (frames instanceof HeldFrames) frames.release();
    },
    preloadAll: async () =>
      (await import('./view/context')).preloadEverything(kit),
    assetsIdle: () => idle(kit),
    layout: () => kit.session?.layout ?? null,
    musicDrift: () => kit.audio.music.drift,
    art: kit.art,
  };
}
