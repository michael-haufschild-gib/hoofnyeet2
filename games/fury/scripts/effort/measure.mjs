import { MOBILE_HZ } from '../players/people.mjs';
import { thumbOf } from '../players/thumbs.mjs';

const ms = 1000 / MOBILE_HZ;
const epsilon = 1e-6;

function series() {
  return { stamps: [], start: 0, sustain: 0, peak: 0, five: 0 };
}

// Right-closed physical windows. A simultaneous chord is two distinct downs.
function press(series, at) {
  const { stamps } = series;
  stamps.push(at);
  while (stamps[series.start] <= at - 1000 + epsilon) series.start++;
  while (stamps[series.sustain] <= at - 5000 + epsilon) series.sustain++;
  series.peak = Math.max(series.peak, stamps.length - series.start);
  series.five = Math.max(series.five, stamps.length - series.sustain);
}

function checkDown(e, partner, previous, style) {
  if (thumbOf(e.pad) !== e.hand) throw new Error('Wrong thumb');
  const floor = style.elite ? 65 : 83;
  if (!partner && previous + floor > e.ms + epsilon)
    throw new Error('Distinct presses too close');
  if (e.ms < (e.tick - 1) * ms - epsilon || e.ms > e.tick * ms + epsilon)
    throw new Error('Backdated input');
}

/** Actual contacts, including failed spellings, both halves of each pair and every SPECIAL. */
export class EffortMeasure {
  fingers = [series(), series(), series()];
  pads = { L: 0, P: 0, S: 0, R: 0 };
  mask = 0;
  freeSince = null;
  idle = 0;
  rests = 0;
  long = 0;
  longest = 0;
  active = false;
  ticks = 0;
  pairs = 0;
  constructor(style) {
    this.style = style;
  }
  close(at) {
    if (this.freeSince === null) return;
    const gap = at - this.freeSince;
    this.idle += gap;
    if (gap >= 1000 - epsilon) {
      this.rests++;
      this.long += gap;
    }
    this.longest = Math.max(this.longest, gap);
    this.freeSince = null;
  }
  edge = (e, partner) => {
    const bit = 1 << e.hand;
    if (Boolean(this.mask & bit) === e.down) throw new Error('Unbalanced hold');
    this.mask ^= bit;
    if (!e.down) {
      if (!this.mask && this.active) this.freeSince = e.ms;
      return;
    }
    if (!this.active) throw new Error('Press outside combat');
    checkDown(e, partner, this.fingers[2].stamps.at(-1) ?? -1000, this.style);
    this.close(e.ms);
    this.pads[e.pad]++;
    if (partner) this.pairs++;
    press(this.fingers[e.hand], e.ms);
    press(this.fingers[2], e.ms);
  };
  // Count only gaps within a playable wave or boss, excluding the countdown and truce.
  begin(combat, tick) {
    if (combat) this.ticks++;
    if (this.active === combat) return;
    this.active = combat;
    const start = (tick - 1) * ms;
    if (!combat) this.close(start);
    else if (!this.mask) this.freeSince = start;
  }
  finish(tick) {
    this.close(tick * ms);
    return {
      ticks: this.ticks,
      ...this.pads,
      pairs: this.pairs,
      peak: this.fingers.map((f) => f.peak),
      five: this.fingers.map((f) => f.five),
      freeMs: Math.round(this.idle),
      restMs: Math.round(this.long),
      longestMs: Math.round(this.longest),
      rests: this.rests,
    };
  }
}
