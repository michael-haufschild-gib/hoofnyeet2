/**
 * The quality tier the host draws at: the frame governor's tier
 * (@kiln/core#createGovernor), never cheaper than the floor the memory
 * budget pushed it to.
 */

import {
  createGovernor,
  type Governor,
  type Signal,
  type SignalSource,
  signal,
  type Tier,
} from '@kiln/core';
import { TIER_DOWN } from './meter.ts';

/** The governor and the budget's floor, as one tier signal. */
export class Quality {
  private readonly governor: Governor;
  private readonly tier: SignalSource<Tier>;
  private floor: Tier = 0;

  /** Starts at `tier` (3 after a crash loop). */
  constructor(tier: Tier) {
    this.governor = createGovernor(tier);
    this.tier = signal<Tier>(tier);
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
    const next: Tier = governed > this.floor ? governed : this.floor;
    if (next !== this.tier.get()) this.tier.set(next);
    return next;
  }

  /** Resume starts a fresh evidence window without extending a load hold. */
  loaded(ms: number, reason?: 'load' | 'resume'): void {
    this.governor.load(ms, reason);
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
