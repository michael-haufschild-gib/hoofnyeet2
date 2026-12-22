// A single whole-ms interval cannot tell 144 from 165. Require a short,
// consistent span before skipping any callback. Unknown rates stay native.
const CONFIRM = 12;
const SLOP_MS = 1;
const FRESH_MS = 250;
const PANELS = [90, 120, 144, 150, 160, 165, 180, 200, 240] as const;

function panel(span: number, saving: boolean) {
  for (const hz of PANELS)
    if (Math.abs(span - (1000 * CONFIRM) / hz) <= SLOP_MS)
      return hz === 90 && !saving ? 0 : hz;
  return 0;
}

// Prefer exact 60. Otherwise keep at least 60, or 45 under Battery Saver.
function divisor(hz: number, saving: boolean) {
  return Math.floor(hz / (saving && hz % 60 !== 0 ? 45 : 60));
}

/** A phone's whole-callback presentation schedule, independent of input and ticks. */
export class PresentationCadence {
  private callbacks = 0;
  private span = 0;
  private source = 0;
  private stride = 1;
  private missed = false;
  private last: number | undefined;
  private paint = 0;

  /** The governor counts missed presentations against the requested rate. */
  get hz() {
    return this.source ? this.source / this.stride : undefined;
  }

  /** Each run, resume, or exit from held frames must qualify afresh. */
  reset(): void {
    this.callbacks = 0;
    this.span = 0;
    this.source = 0;
    this.missed = false;
    this.last = undefined;
  }

  private shifted(gap: number) {
    if (!this.source)
      return (
        this.callbacks > 0 &&
        Math.abs(gap - this.span / this.callbacks) > SLOP_MS
      );
    const period = 1000 / this.source;
    const drift = this.span + gap - (this.callbacks + 1) * period;
    return Math.abs(gap - period) > SLOP_MS || Math.abs(drift) > SLOP_MS;
  }

  // One missed callback keeps its target. A sustained change such as
  // 180 → 90 must release a longer stride. At half rate, the governor
  // still needs to see consecutive missed presentations.
  private late(gap: number) {
    if (!this.source || (this.missed && this.source > 120)) return false;
    const period = 1000 / this.source;
    const slots = Math.round(gap / period);
    return slots > 1 && Math.abs(gap - slots * period) <= SLOP_MS;
  }

  /** @hot */
  private observe(gap: number, saving: boolean) {
    if (gap <= 0 || gap >= FRESH_MS || (this.source === 90 && !saving)) {
      this.reset();
      return;
    }
    if (this.late(gap)) {
      this.missed = true;
      this.callbacks = 0;
      this.span = 0;
      return;
    }
    if (this.shifted(gap)) this.reset();
    this.missed = false;
    this.span += gap;
    this.callbacks++;
    if (this.callbacks === CONFIRM) {
      this.source ||= panel(this.span, saving);
      this.callbacks = 0;
      this.span = 0;
    }
  }

  /** Observe every display callback. A forced paint starts a new interval. @hot */
  due(ms: number, force: boolean, saving: boolean): boolean {
    const active = this.hz;
    const gap = this.last === undefined ? 0 : ms - this.last;
    this.observe(gap, saving);
    this.last = ms;
    if (this.source) this.stride = divisor(this.source, saving);
    // Compare to the last actual submission, with half a slot for jitter.
    if (
      active &&
      active === this.hz &&
      !force &&
      ms - this.paint < ((this.stride - 0.5) * 1000) / this.source
    )
      return false;
    this.paint = ms;
    return true;
  }
}
