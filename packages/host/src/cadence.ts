/**
 * A high-refresh phone can present at half rate without steering the simulation.
 * Use only an even divisor. Short windows are deliberate: a browser can switch
 * from 120 to 90 or 60 as soon as the player takes a thumb off the glass.
 */
const CONFIRM = 12;
const SLOP_MS = 1;
const FRESH_MS = 250;
type Target = 45 | 60;

function target(gap: number, saving: boolean): Target | undefined {
  if (Math.abs(gap - 1000 / 120) <= SLOP_MS) return 60;
  // A phone that stays at 90 Hz in power-saving mode cannot present 60 evenly.
  if (saving && Math.abs(gap - 1000 / 90) <= SLOP_MS) return 45;
  return undefined;
}

/** Present on alternate callbacks only after the phone has held a matching display rate. */
export class PresentationCadence {
  private callbacks = 0;
  private candidate: Target = 60;
  private last: number | undefined;
  private paint = 0;

  /** The governor counts missed presentations against the requested rate. */
  get hz() {
    return this.callbacks === CONFIRM ? this.candidate : undefined;
  }

  /** Each run, resume, or exit from held frames must qualify afresh. */
  reset(): void {
    this.callbacks = 0;
    this.last = undefined;
  }

  /** @hot */
  private observe(gap: number, saving: boolean) {
    const next = target(gap, saving);
    if (next !== undefined) {
      if (this.candidate !== next) this.callbacks = 0;
      this.candidate = next;
      if (this.callbacks < CONFIRM) this.callbacks++;
    } else if (
      !this.hz ||
      (this.candidate === 45 && !saving) ||
      !multiple(gap, 500 / this.candidate)
    )
      this.callbacks = 0;
  }

  /** One observation per display callback. Missed callbacks cost no extra wait. @hot */
  due(ms: number, force: boolean, saving: boolean): boolean {
    const gap = this.last === undefined ? 0 : ms - this.last;
    this.last = ms;
    const active = this.hz;
    this.observe(gap, saving);
    // Compare to the last actual submission. A missed callback may flip the parity.
    if (
      active &&
      active === this.hz &&
      !force &&
      ms - this.paint < 0.75 * (1000 / active)
    )
      return false;
    this.paint = ms;
    return true;
  }
}

function multiple(ms: number, period: number) {
  const slots = Math.round(ms / period);
  return slots > 1 && ms < FRESH_MS && Math.abs(ms - slots * period) <= SLOP_MS;
}
