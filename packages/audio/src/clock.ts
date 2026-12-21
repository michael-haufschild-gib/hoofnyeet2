/**
 * The audio clock (design §3.6): sim time as the player hears it, read from
 * the device's output timestamps or its reported latency, on page time
 * while awaiting activation or after loss. It is the Runner's ClockPort.
 */

import type { ClockPort, FramePort } from '@kiln/core';
import type { AudioDevice, DeviceContext } from './device.ts';

/**
 * Where heard time comes from: 'timestamp' (getOutputTimestamp, carried on
 * by page time since it was taken), 'latency' (currentTime less the reported
 * latencies, when the timestamp is missing or fails a check) or 'wall' (page
 * time before unlock, during a blocked game wake or after unexpected loss).
 */
export type ClockSource = 'timestamp' | 'latency' | 'wall';

/**
 * Sim seconds as the player hears them:
 * `simNow = heard − origin + calibration`, where heard is the context time of
 * the frame at the speaker now (latency is already in it, so it is never
 * subtracted again). The reading never goes back, apart from rebase().
 */
export interface AudioClock extends ClockPort {
  /**
   * The context time to start a sound at for it to be heard at sim time
   * `simS`: simS + origin − calibration. It may be before currentTime (a
   * moment already heard). Meaningless while source is 'wall'.
   */
  device(simS: number): number;
  /** Seconds from currentTime to the frame heard, as of the last reading: what a sound started now waits before it is heard. 0 on wall time. */
  readonly latencyS: number;
  /** Where the last reading came from. */
  readonly source: ClockSource;
  /**
   * Sets the player's offset, added to sim time: positive when they hear the
   * audio earlier than the estimate says. Takes effect as any correction does.
   */
  calibrate(offsetS: number): void;
  /**
   * Stops watching the device, so a clock made per run can go with the run's
   * scope (@kiln/core#Scope.own); the device lives on. Read it no more after.
   */
  dispose(): void;
}

/** Corrections up to this many seconds slew; larger ones step. */
const STEP_S = 0.05;
/** The fastest slew: seconds of correction per second of page time. */
const SLEW_PER_S = 0.02;
/** A timestamp more than this many seconds behind currentTime is stale. */
const STALE_S = 0.5;

/** What a reading follows: a source, or nothing while the clock is held. */
type Reading = ClockSource | 'held';

/** 'hold': the reading jumped back by more than STEP_S, and the clock waits for it. */
type Correction = 'slew' | 'hold';

/** An explicit shutdown holds a clock that has already followed the device. */
type Phase = 'wall' | 'device';

/** A running game can advance silently while a recording waits for its renderer. */
type Wake = 'hold' | 'continue';

/** The AudioClock over one device and the page clock its timestamps share. */
class HeardClock<C extends DeviceContext> implements AudioClock {
  private readonly audio: AudioDevice<C>;
  private readonly page: Pick<FramePort, 'now'>;
  private readonly wake: Wake;
  private readonly unwatch: () => void;
  private phase: Phase = 'wall';
  private last: Reading = 'held';
  private correction: Correction = 'slew';
  private from: ClockSource = 'wall';
  /** Heard seconds at sim zero (context or page seconds, by source). */
  private origin = 0;
  private calibration = 0;
  /** The calibration the last reading was taken with. */
  private applied = 0;
  /** The published reading and the page ms it was taken at. */
  private sim = 0;
  private simMs: number;
  private wallStartMs = 0;
  /** The last raw reading less the published one: the correction still owed. */
  private owed = 0;
  private heard = 0;
  private lag = 0;
  /** contextTime of the last timestamp used, which a later one may not undercut. */
  private stamp = 0;
  private heldS: number | undefined;
  private earliestStampMs: number | undefined;

  constructor(audio: AudioDevice<C>, page: Pick<FramePort, 'now'>, wake: Wake) {
    this.audio = audio;
    this.page = page;
    this.wake = wake;
    this.simMs = page.now();
    this.now();
    // Reading at each change fixes a stop or a restart at the moment it happens, not at the next frame.
    this.unwatch = audio.on(() => this.now());
  }

  get running(): boolean {
    return this.mode() !== 'held';
  }

  get source(): ClockSource {
    return this.from;
  }

  get latencyS(): number {
    return this.lag;
  }

  /**
   * Reads the device, keeps sim time continuous across a source switch or a
   * restart, and slews or steps toward the new reading.
   * @hot
   */
  now(): number {
    const ms = this.page.now();
    const mode = this.mode();
    if (mode !== 'device') this.heldS ??= this.audio.context?.currentTime;
    if (mode === 'held') {
      this.last = 'held';
      this.simMs = ms;
      return this.sim;
    }
    const reading = mode === 'wall' ? this.wall(ms) : this.read(ms);
    if (reading !== this.last) {
      // Held time is not sim time: a restart goes on from the held reading.
      if (this.last === 'held') this.simMs = ms;
      this.solve((ms - this.simMs) / 1000);
    }
    this.last = reading;
    this.from = reading;
    const raw = this.heard - this.origin + this.calibration;
    this.sim = this.corrected(raw, ms);
    this.simMs = ms;
    this.owed = raw - this.sim;
    this.applied = this.calibration;
    return this.sim;
  }

  at(eventMs: number): number {
    return this.now() - (this.simMs - eventMs) / 1000;
  }

  rebase(simS: number): void {
    // A wake can settle before the next frame. Anchor the fallback without
    // folding page-time rounding into the device's pending correction.
    if (this.last === 'held' && this.mode() === 'wall') {
      this.simMs = this.page.now();
      this.wallStartMs = this.simMs;
      this.from = this.wall(this.simMs);
      this.last = this.from;
    } else this.now();
    this.sim = simS;
    // A held song can already owe a seek against a silently advancing game.
    if (this.last !== 'held' || this.audio.resumePending) this.solve(0);
  }

  device(simS: number): number {
    return simS + this.origin - this.calibration;
  }

  dispose(): void {
    this.unwatch();
  }

  calibrate(offsetS: number): void {
    if (!Number.isFinite(offsetS))
      throw new RangeError(
        `[AGENT FIX]: AudioClock.calibrate(${offsetS}): the offset must be a finite number of seconds.`,
      );
    this.calibration = offsetS;
  }

  /** A permanently lost context can never resume. A live game can still play silently. */
  private mode(): 'held' | 'wall' | 'device' {
    const state = this.audio.state;
    if (state === 'running') return 'device';
    if (state === 'closed' && !this.audio.closedByOwner) return 'wall';
    if (state === 'suspended')
      return this.wake === 'continue' && this.audio.resumePending
        ? 'wall'
        : 'held';
    if (state === 'interrupted') return 'held';
    return this.phase === 'wall' ? 'wall' : 'held';
  }

  /**
   * Moves the origin so this reading is where the published one would be
   * `dt` seconds on, plus what was still owed and any calibration change
   * since: a jump in heard time is absorbed, a correction under way goes on.
   * @hot
   */
  private solve(dt: number): void {
    this.origin = this.heard + this.applied - this.sim - dt - this.owed;
  }

  /**
   * Page time as heard time.
   * @hot
   */
  private wall(ms: number): ClockSource {
    // Subtract ms before conversion so page uptime cannot shift a boundary tap.
    this.heard = (ms - this.wallStartMs) / 1000;
    this.lag = 0;
    return 'wall';
  }

  /**
   * The design's formula: the timestamp carried on by page time when it
   * passes every check, else currentTime less the reported latencies.
   * @hot
   */
  private read(ms: number): ClockSource {
    this.phase = 'device';
    const context = this.audio.context;
    if (context === null) return this.wall(ms);
    const now = context.currentTime;
    if (this.heldS !== undefined) {
      // A cached pair can look recent on a frozen context. Accept only page
      // times the renderer could have reached since it started moving again.
      this.earliestStampMs = ms - (now - this.heldS) * 1000;
      this.heldS = undefined;
    }
    const ts = context.getOutputTimestamp?.();
    const at = ts?.contextTime ?? 0;
    const pt = ts?.performanceTime ?? 0;
    const heard = at + (ms - pt) / 1000;
    // A clock joining an already running device never saw the hold. Its
    // first speaker sample cannot project beyond what has been rendered.
    const fresh =
      this.earliestStampMs === undefined
        ? heard <= now
        : pt >= this.earliestStampMs;
    if (
      at > 0 &&
      pt > 0 &&
      fresh &&
      at <= now &&
      now - at <= STALE_S &&
      at >= this.stamp
    ) {
      this.earliestStampMs ??= pt;
      this.stamp = at;
      this.heard = heard;
      this.lag = now - this.heard;
      return 'timestamp';
    }
    this.lag = context.baseLatency + (context.outputLatency || 0);
    this.heard = now - this.lag;
    return 'latency';
  }

  /**
   * The published reading for `raw` at page time `ms`: within STEP_S of
   * where the last one would be by now, it slews toward raw at SLEW_PER_S;
   * further ahead it steps there; further back it holds until raw catches up.
   * @hot
   */
  private corrected(raw: number, ms: number): number {
    if (this.correction === 'hold') {
      if (raw < this.sim) return this.sim;
      this.correction = 'slew';
      return raw;
    }
    const dt = (ms - this.simMs) / 1000;
    const expected = this.sim + dt;
    const error = raw - expected;
    if (error > STEP_S) return raw;
    if (error < -STEP_S) {
      if (raw >= this.sim) return raw;
      this.correction = 'hold';
      return this.sim;
    }
    const limit = SLEW_PER_S * dt;
    return expected + Math.min(limit, Math.max(-limit, error));
  }
}

/**
 * The clock over `audio`, reading 0 now. `page` is the page clock in ms
 * that input stamps and output timestamps share (the platform's FramePort).
 * Page time serves before unlock, without Web Audio or after unexpected
 * context loss. Suspension, interruption and explicit shutdown after playback
 * hold the clock. With wake 'continue', a Runner can rebase on page time
 * immediately after requesting resume, even if a gesture is still needed.
 * Corrections up to 50 ms slew at 20 ms per second of page
 * time. Larger ones step forward at once (the Runner sees a gap) or hold
 * until the reading catches up after a backward step. A source switch,
 * a restart and rebase() move the origin instead, so sim time goes on
 * without a jump, and a correction under way, a calibration change among
 * them, goes on after it. It watches the device until dispose().
 */
export function createAudioClock<C extends DeviceContext>(
  audio: AudioDevice<C>,
  page: Pick<FramePort, 'now'>,
  wake: Wake = 'hold',
): AudioClock {
  return new HeardClock(audio, page, wake);
}
