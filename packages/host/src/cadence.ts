/**
 * A high-refresh phone can present at half rate without steering the simulation.
 * Use only an even divisor. Short windows are deliberate: a browser can switch
 * from 120 to 90 or 60 as soon as the player takes a thumb off the glass.
 */
const CALLBACK_MS = 1000 / 120;
const CONFIRM = 12;
const SLOP_MS = 1;
const FRESH_MS = 250;

/** Request 60 only after a sustained sequence of 120 Hz callbacks. */
export class PresentationCadence {
  private callbacks = 0;
  private last: number | undefined;
  private paint = 0;

  /** The governor counts missed presentations against the requested rate. */
  get hz() {
    return this.callbacks === CONFIRM ? 60 : undefined;
  }

  /** Each run, resume, or exit from held frames must qualify afresh. */
  reset(): void {
    this.callbacks = 0;
    this.last = undefined;
  }

  /** One observation per display callback. Missed callbacks cost no extra wait. @hot */
  due(ms: number, force: boolean): boolean {
    const gap = this.last === undefined ? 0 : ms - this.last;
    this.last = ms;
    const active = this.callbacks === CONFIRM;
    if (Math.abs(gap - CALLBACK_MS) <= SLOP_MS) {
      if (!active) this.callbacks++;
    } else if (!active || !multiple(gap)) this.callbacks = 0;
    // Compare to the last actual submission, not the parity of a frame counter.
    if (active && this.hz && !force && ms - this.paint < 1.5 * CALLBACK_MS)
      return false;
    this.paint = ms;
    return true;
  }
}

function multiple(ms: number) {
  const slots = Math.round(ms / CALLBACK_MS);
  return (
    slots > 1 && ms < FRESH_MS && Math.abs(ms - slots * CALLBACK_MS) <= SLOP_MS
  );
}
