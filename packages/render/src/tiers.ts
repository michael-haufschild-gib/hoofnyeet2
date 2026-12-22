/**
 * The quality tier the host draws at: the frame governor's tier
 * (@kiln/core#createGovernor), never cheaper than the floor the memory
 * budget pushed it to.
 */

import {
  createGovernor,
  type Governor,
  type MemoryBudget,
  type ThermalState,
  type Signal,
  type SignalSource,
  signal,
  type Tier,
  type ViewportInfo,
} from '@kiln/core';
import type { Surface } from './gpu.ts';
import { canRaiseDetail, resolutionAt, TIER_DOWN } from './meter.ts';

const COOL_MS = 30_000;
const WARM_MS = 2_000;
const STEP_UP = [0, 0, 1, 2] as const;

function hotTier(heat: ThermalState, span: number): Tier {
  if (heat === 'critical') return 3;
  if (heat === 'serious') return 2;
  if (heat === 'moderate' && span >= WARM_MS) return 1;
  return 0;
}

// Read a cached value on presentations only. Native callbacks never resize an active draw.
class PowerLimit {
  private readonly device: Signal<ThermalState> | undefined;
  private readonly powerSaving: Signal<boolean> | undefined;
  private saving: boolean;
  private readonly budget: MemoryBudget;
  private state: ThermalState;
  private limit: Tier;
  private since = 0;
  private last: number | undefined;

  constructor(
    budget: MemoryBudget,
    device?: Signal<ThermalState>,
    powerSaving?: Signal<boolean>,
  ) {
    this.device = device;
    this.powerSaving = powerSaving;
    this.budget = budget;
    this.state = device?.get() ?? 'unknown';
    this.saving = powerSaving?.get() ?? false;
    this.limit = this.minimum(0);
  }

  // Reduce backing pixels while the OS requests savings. Keep the same logical screen and input cadence.
  private minimum(span: number): Tier {
    const requested = hotTier(this.state, span);
    return this.saving && requested < 2 ? 2 : requested;
  }

  reset() {
    this.last = undefined;
  }

  // Waiting through a pause, a load or a dropped connection is not evidence of cooling.
  private duration(ms: number) {
    const state = this.device?.get() ?? 'unknown';
    const saving = this.powerSaving?.get() ?? false;
    if (
      this.last === undefined ||
      ms < this.last ||
      ms - this.last > 250 ||
      state !== this.state ||
      saving !== this.saving
    ) {
      this.since = ms;
      this.state = state;
      this.saving = saving;
    }
    this.last = ms;
    return ms - this.since;
  }

  private ease(ms: number) {
    this.since = ms;
    const { budget } = this;
    if (!canRaiseDetail(budget)) return;
    this.limit = STEP_UP[this.limit];
  }

  private cool(ms: number, calm: boolean, governor: Governor) {
    // A phone capped at 30 Hz can look perfectly steady even under throttling.
    if (governor.hz > 0 && governor.hz < 59) this.since = ms;
    if (calm && ms - this.since >= COOL_MS && governor.headroom) this.ease(ms);
  }

  /** @hot */
  frame(ms: number, calm: boolean, previous: Tier, governor: Governor): Tier {
    const minimum = this.minimum(this.duration(ms));
    if (minimum > this.limit) this.limit = minimum;
    // With no readings at launch there is nothing to undo. A lost signal
    // after pressure can only ease back as slowly as a confirmed recovery.
    if (this.state === 'nominal' || this.state === 'unknown') {
      if (this.limit > minimum) this.cool(ms, calm, governor);
    } else if (previous > this.limit) this.limit = previous;
    return this.limit;
  }

  first(tier: Tier): Tier {
    return this.limit > tier ? this.limit : tier;
  }
}

/** Frame pacing, system pressure and the memory floor as one tier signal. */
export class Quality {
  private readonly governor: Governor;
  private readonly tier: SignalSource<Tier>;
  private floor: Tier = 0;
  private readonly pressure: PowerLimit | undefined;

  /** Starts at `tier` (3 after a crash loop). */
  constructor(
    tier: Tier,
    budget: MemoryBudget,
    thermal?: Signal<ThermalState>,
    powerSaving?: Signal<boolean>,
  ) {
    this.governor = createGovernor(tier);
    this.pressure =
      thermal || powerSaving
        ? new PowerLimit(budget, thermal, powerSaving)
        : undefined;
    this.tier = signal<Tier>(this.pressure?.first(tier) ?? tier);
  }

  /** Launch, resize and context recovery must all honor the same current limit. */
  surface(
    { width, height, dpr }: Pick<ViewportInfo, 'width' | 'height' | 'dpr'>,
    maxDpr: number,
  ): Surface {
    return {
      width,
      height,
      resolution: resolutionAt(this.tier.get(), dpr, maxDpr),
    };
  }

  /** The tier drawn at; it tells subscribers when it moves. */
  get signal(): Signal<Tier> {
    return this.tier;
  }

  /**
   * Feeds one display frame to the governor (`ms` on the host's clock,
   * `calm` from GameDef.calm) and moves the tier if it changed.
   * @hot
   */
  frame(ms: number, calm: boolean, presentationHz?: number | null): Tier {
    const governed = this.governor.frame(ms, calm, presentationHz);
    const limit =
      this.pressure?.frame(ms, calm, this.tier.get(), this.governor) ?? 0;
    const floor = limit > this.floor ? limit : this.floor;
    const next: Tier = governed > floor ? governed : floor;
    if (next !== this.tier.get()) this.tier.set(next);
    return next;
  }

  /** Resume starts a fresh evidence window without extending a load hold. */
  loaded(ms: number, reason?: 'load' | 'resume'): void {
    this.governor.load(ms, reason);
    this.pressure?.reset();
  }

  /** The budget ran over: one tier cheaper from now on. False when already at tier 3. */
  drop(): boolean {
    const now = this.tier.get();
    if (now === 3) return false;
    this.floor = TIER_DOWN[now];
    this.tier.set(this.floor);
    return true;
  }
}
