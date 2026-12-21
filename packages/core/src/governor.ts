/**
 * The quality governor of design §3.4: it watches display frames and moves
 * the render quality tier down when frames come late and up when they come
 * on time for long enough, spaced so a player never sees quality hunt.
 */

/**
 * A render quality tier: 0 is full quality, 3 the cheapest. The render host
 * maps tiers 1-3 to resolution (0.85×, 0.7×, then 1 CSS px), then cheaper
 * costly passes, then fewer particles; no tier hides a layer.
 */
export type Tier = 0 | 1 | 2 | 3;

/** A tier change a governor waits to make: one tier 'down' (cheaper), 'up', or 'none'. */
export type TierStep = 'none' | 'down' | 'up';

/** The quality governor one host runs over its frames; see createGovernor. */
export interface Governor {
  /** The tier the render host should draw at now. */
  readonly tier: Tier;
  /**
   * The requested presentation rate in Hz. In automatic mode, the latest
   * window's estimate (30, 45, 60, 90, 120 or 144), or 0 before it closes.
   */
  readonly hz: number;
  /** A complete fast streak, even at full quality when no further promotion can be proposed. */
  readonly headroom: boolean;
  /** The change waiting for its moment, or 'none'. */
  readonly pending: TierStep;
  /**
   * Feed one presentation at its rAF stamp with GameDef.calm. Supply the
   * intended Hz on each call. Missing, nonpositive or nonfinite rates use
   * automatic detection. A rate change starts a fresh observation window.
   * Returns this frame's tier without allocating.
   * @hot
   */
  frame(ms: number, calm: boolean, presentationHz?: number | null): Tier;
  /**
   * Says a load happened at `ms` (assets, a level start, a context restore):
   * frames within the 3 s after it count for nothing and no change lands in
   * them, and the evidence gathered so far, with any pending change, is
   * dropped. A resume drops evidence without adding or shortening a hold.
   * Both preserve the cooldowns between quality changes.
   */
  load(ms: number, reason?: 'load' | 'resume'): void;
}

/** The display rates a median frame interval snaps to, in Hz. */
const RATES = [30, 60, 90, 120, 144] as const;
/** Frames are judged in windows of this many ms of frame stamps. */
const WINDOW_MS = 2000;
/**
 * Late frames on a vsync display last whole display periods, so once more
 * than half a window is late its median is a multiple of the period. A
 * median at least this many times the window's 25th-percentile interval
 * marks such a window: the 25th percentile, an on-time frame until three
 * quarters are late, gives the rate. Below it the median does, which jitter
 * cannot pull to a faster rate the way it pulls a low percentile.
 */
const LATE_MEDIAN = 1.5;
/** The percentile a mostly late window takes the display period from. */
const ON_TIME_PERCENT = 25;
/** A window is slow when its p95 interval passes this many target intervals. */
const SLOW = 1.3;
/** This many slow windows in a row call for a step down. */
const SLOW_WINDOWS = 2;
/** A window is fast when its p95 interval stays under this many target intervals. */
const FAST = 1.1;
/** Fast windows in a row covering this many ms call for a step up. */
const FAST_MS = 12_000;
/** Nothing counts or changes within this many ms after a load. */
const LOAD_QUIET_MS = 3000;
/** At most one change per this many ms. */
const CHANGE_GAP_MS = 4000;
/** No step up within this many ms after a step down. */
const UP_AFTER_DOWN_MS = 20_000;
/** A pending change lands when the game is calm, or after this many ms regardless. */
const PENDING_MS = 6000;
/**
 * A frame interval longer than this (the Runner's skip threshold) is a hitch
 * or a hidden page, not render cost: it starts a new window and counts for
 * nothing.
 */
const GAP_MS = 250;
/** Histogram bins per ms of frame interval. */
const BINS_PER_MS = 4;
const BINS = GAP_MS * BINS_PER_MS + 1;
// A 90 Hz display presenting every other refresh straddles the 22.25 ms
// bin boundary. Its two bin centres would snap to 60 and 30 respectively.
const HALF_RATE = 45;
const HALF_RATE_BIN = Math.floor((1000 * BINS_PER_MS) / HALF_RATE);
/** A time long before any frame: no change or load has happened yet. */
const LONG_AGO = -Number.MAX_VALUE;

const DOWN: Readonly<Record<Tier, Tier>> = { 0: 1, 1: 2, 2: 3, 3: 3 };
const UP: Readonly<Record<Tier, Tier>> = { 0: 0, 1: 0, 2: 1, 3: 2 };

/** The rate of RATES nearest `hz`; the lower one on a tie. */
function snap(hz: number): number {
  let best: number = RATES[0];
  for (const rate of RATES)
    if (Math.abs(rate - hz) < Math.abs(best - hz)) best = rate;
  return best;
}

/** Zero means automatic detection, including when a device withdraws its rate. */
function requestedRate(hz?: number | null): number {
  const rate = hz ?? 0;
  return rate > 0 && Number.isFinite(rate) ? rate : 0;
}

/** The governor's state; createGovernor hands it out as a Governor. */
class FrameGovernor implements Governor {
  tier: Tier;
  hz = 0;
  pending: TierStep = 'none';
  get headroom(): boolean {
    return this.fastMs >= FAST_MS;
  }
  private targetHz = 0;
  /** Frame intervals of the open window, quarter-ms bins. */
  private readonly bins = new Uint32Array(BINS);
  private samples = 0;
  private start = LONG_AGO;
  private last = LONG_AGO;
  private slowWindows = 0;
  private fastMs = 0;
  private pendingSince = LONG_AGO;
  private changedAt = LONG_AGO;
  private downAt = LONG_AGO;
  private quietUntil = LONG_AGO;

  constructor(tier: Tier) {
    this.tier = tier;
  }

  /**
   * Counts the interval since the last frame into the open window, closes
   * the window once it spans 2 s, then lands a pending change if it may.
   * @hot
   */
  frame(ms: number, calm: boolean, presentationHz?: number | null): Tier {
    const interval = ms - this.last;
    if (interval < 0) return this.tier;
    const target = requestedRate(presentationHz);
    if (target !== this.targetHz || (target > 0 && interval > GAP_MS)) {
      this.targetHz = target;
      this.reset(ms);
      return this.tier;
    }
    if (interval === 0) return this.tier;
    this.last = ms;
    if (ms <= this.quietUntil || interval > GAP_MS) {
      this.restart(ms);
      return this.tier;
    }
    this.count(interval);
    if (ms - this.start >= WINDOW_MS) this.close(ms);
    this.settle(ms, calm);
    return this.tier;
  }

  load(ms: number, reason: 'load' | 'resume' = 'load'): void {
    if (reason === 'load')
      this.quietUntil = Math.max(this.quietUntil, ms + LOAD_QUIET_MS);
    this.reset(ms);
  }

  private reset(ms: number): void {
    this.last = ms;
    this.hz = this.targetHz;
    this.restart(ms);
    this.forget();
    this.pending = 'none';
  }

  /** Empties the window and starts the next one at `ms`. */
  private restart(ms: number): void {
    this.start = ms;
    if (this.samples === 0) return;
    this.bins.fill(0);
    this.samples = 0;
  }

  /** Drops the slow and fast evidence gathered so far. */
  private forget(): void {
    this.slowWindows = 0;
    this.fastMs = 0;
  }

  private count(interval: number): void {
    const bin = Math.min(BINS - 1, Math.floor(interval * BINS_PER_MS));
    this.bins[bin] = (this.bins[bin] ?? 0) + 1;
    this.samples += 1;
  }

  /** The window's `percent`-th percentile interval in ms (nearest rank, bin middle). */
  private percentile(percent: number): number {
    const rank = Math.ceil((this.samples * percent) / 100);
    let seen = 0;
    for (let bin = 0; bin < BINS; bin += 1) {
      seen += this.bins[bin] ?? 0;
      if (seen >= rank) return (bin + 0.5) / BINS_PER_MS;
    }
    return GAP_MS;
  }

  /** The window's display period in ms: see LATE_MEDIAN. */
  private period(): number {
    const median = this.percentile(50);
    const onTime = this.percentile(ON_TIME_PERCENT);
    return median >= LATE_MEDIAN * onTime ? onTime : median;
  }

  private halfRate(): boolean {
    const steady =
      (this.bins[HALF_RATE_BIN] ?? 0) + (this.bins[HALF_RATE_BIN + 1] ?? 0);
    return steady * 100 >= 95 * this.samples;
  }

  /** A known target still applies when every other presentation missed its slot. */
  private close(ms: number): void {
    if (!this.targetHz && this.halfRate()) {
      // A reduced cadence gives no evidence of spare rendering capacity.
      this.hz = HALF_RATE;
      this.restart(ms);
      this.forget();
      if (this.pending === 'up') this.pending = 'none';
      return;
    }
    this.hz = this.targetHz || snap(1000 / this.period());
    const target = 1000 / this.hz;
    const p95 = this.percentile(95);
    const span = ms - this.start;
    this.restart(ms);
    if (p95 > SLOW * target) this.slow(ms);
    else if (p95 < FAST * target) this.fast(ms, span);
    else this.forget();
  }

  /** A slow window: it ends any fast run and cancels a pending step up. */
  private slow(ms: number): void {
    this.fastMs = 0;
    this.slowWindows += 1;
    if (this.pending === 'up') this.pending = 'none';
    if (this.slowWindows >= SLOW_WINDOWS && this.tier < 3)
      this.propose('down', ms);
  }

  /** A fast window `span` ms long: it ends any slow run. */
  private fast(ms: number, span: number): void {
    this.slowWindows = 0;
    this.fastMs += span;
    if (this.fastMs >= FAST_MS && this.tier > 0 && this.pending === 'none')
      this.propose('up', ms);
  }

  private propose(step: TierStep, ms: number): void {
    if (this.pending === step) return;
    this.pending = step;
    this.pendingSince = ms;
  }

  /** Lands the pending change at `ms` when the spacing rules and the game allow. */
  private settle(ms: number, calm: boolean): void {
    if (this.pending === 'none') return;
    if (ms - this.changedAt < CHANGE_GAP_MS) return;
    if (this.pending === 'up' && ms - this.downAt < UP_AFTER_DOWN_MS) return;
    if (!calm && ms - this.pendingSince < PENDING_MS) return;
    if (this.pending === 'down') {
      this.tier = DOWN[this.tier];
      this.downAt = ms;
    } else this.tier = UP[this.tier];
    this.changedAt = ms;
    this.pending = 'none';
    this.forget();
  }
}

/**
 * A governor starting at `tier` (default 0; a host that suspects a crash
 * loop starts at 3). It judges 2 s windows against the requested cadence.
 * A change of target or a gap over 0.25 s with a known target cancels
 * proposals and restarts observation. Without a requested rate, if at
 * least 95% of intervals are in [22, 22.5) ms the window reads 45 Hz,
 * breaks both streaks and cancels a pending promotion. Otherwise the
 * window's median interval, snapped to 30, 60, 90, 120 or 144 Hz, is the
 * target, or its 25th-percentile interval when the median is at least 1.5×
 * that (most frames late, so late frames cannot halve the target; past three
 * quarters late a window reads as a slower display). A window whose p95
 * interval passes 1.3× the target is slow, one under 1.1× is fast. Two slow
 * windows in a row propose a step down; fast
 * windows in a row spanning 12 s propose a step up, and a slow window cancels
 * a pending step up. A proposal lands only at least 4 s after the last change,
 * a step up only 20 s after the last step down, never within 3 s of a load,
 * and only on a calm frame unless it has waited 6 s. A landed change starts
 * the evidence afresh; windows keep their 2 s rhythm. Intervals over 0.25 s
 * start a new window and count for nothing.
 */
export function createGovernor(tier: Tier = 0): Governor {
  return new FrameGovernor(tier);
}
