import { commandRestTicks } from '../../src/sim/types/footwork.ts';
import { MOBILE_HZ } from './people.mjs';

// A glance is an opportunity to notice a large HUD change. These intervals
// are hypotheses about attention, separate from the delay to press the pad.
const glanceSeconds = {
  supercasual: 1.1,
  regular: 0.83,
  enthusiast: 0.62,
  speedrunner: 0.43,
};

/** Memory of visible performances, independent of the sim's list of resting moves. */
export class MobileAttention {
  totals = { notices: 0, waitForGold: 0, missedGold: 0, looks: 0 };
  recent = new Map();
  constructor(person, roll) {
    this.person = person;
    this.roll = roll;
    this.interval = MOBILE_HZ * glanceSeconds[person.cohort];
    this.reset();
  }

  reset(cold = true) {
    if (cold) {
      this.recent.clear();
      this.breakAt = null;
    }
    this.next = 0;
    this.seen = false;
    this.since = null;
    this.side = 0;
    this.target = 0;
    this.change = 0;
  }

  remember(code, tick, stop) {
    // A runner can count through a cooldown by feel and still be wrong.
    this.recent.set(
      code,
      tick + commandRestTicks(stop) * (0.9 + this.roll() * 0.2),
    );
  }

  warn(code, tick) {
    // SWITCH says to try something else. Remember that even on an unfamiliar entry.
    this.recent.set(code, tick + MOBILE_HZ * (5 + this.roll() * 4));
  }

  follow(side, tick) {
    if (!side) {
      this.target = 0;
      this.side = 0;
      return 0;
    }
    if (side !== this.target) {
      this.target = side;
      this.change = tick + mobileReaction(this.person, this.roll);
    }
    if (tick >= this.change) this.side = side;
    return this.side;
  }

  look(ready, tick, playing) {
    if (!ready) {
      this.since = null;
      this.seen = false;
    } else if (this.since === null) this.since = tick;
    if (playing || tick < this.next) return;
    this.next = tick + this.interval * (0.45 + this.roll() * 1.1);
    this.totals.looks++;
    if (!ready || this.seen) return;
    if (this.roll() < this.person.missCue) {
      this.totals.missedGold++;
      return;
    }
    this.totals.notices++;
    this.totals.waitForGold += tick - this.since;
    this.seen = true;
  }

  // Moves rest in battle. Fingers still recover over the whole break.
  resume(tick) {
    if (this.breakAt === null) return;
    const idle = tick - this.breakAt;
    for (const [code, until] of this.recent)
      this.recent.set(code, until + idle);
    this.breakAt = null;
  }

  notice(s, tick, playing) {
    if (s.phase !== 'wave' && s.phase !== 'boss') {
      this.breakAt ??= tick;
      if (s.phase === 'demolition') s.side = this.follow(s.side, tick);
      return s;
    }
    this.resume(tick);
    this.look(s.ready, tick, playing);
    s.ready = this.seen;
    s.resting = [];
    for (const [code, until] of this.recent) {
      if (tick >= until) this.recent.delete(code);
      else s.resting.push(code);
    }
    return s;
  }
}

/** One delayed response to a new decision. A learned string runs without a fresh decision at every tap. */
export function mobileReaction(person, roll) {
  const noise = (roll() + roll() + roll() - 1.5) * 0.38;
  return person.snap(
    MOBILE_HZ * (person.react * (1 + noise) + person.delayMs / 1000),
  );
}
