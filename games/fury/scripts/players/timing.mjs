import { MOBILE_HZ } from './people.mjs';

/** One anticipated tap per visible strike ring with a real delay and an occupied-hand veto. */
export class MobileTiming {
  watched = [null, null];
  totals = {
    cued: 0,
    timed: 0,
    missed: 0,
    unavailable: 0,
    observed: 0,
    withdrawn: 0,
    committed: 0,
  };
  latest = 0;
  constructor(person, roll) {
    this.person = person;
    this.roll = roll;
  }
  clear(i, tick) {
    const cue = this.watched[i];
    if (cue && !cue.answered) {
      if (cue.due < tick - this.person.frame) this.totals.committed++;
      else this.totals.withdrawn++;
    }
    this.watched[i] = null;
  }
  listen(visible, tick) {
    if (!visible) return;
    this.latest = tick;
    for (const [i, due] of visible.entries()) {
      if (this.watched[i]?.due === due) continue;
      this.clear(i, tick);
      if (due === null) continue;
      this.totals.observed++;
      this.watched[i] = { due, seen: tick, answered: false };
    }
  }
  attempt(i, cue, tick, hands) {
    const { person, totals } = this;
    const left = cue.due - tick;
    if (left > person.frame / 2) return;
    cue.answered = true;
    const pad = i ? 'R' : 'L';
    if (
      left < -person.frame ||
      tick - cue.seen < person.react * MOBILE_HZ ||
      !hands.available(pad)
    ) {
      totals.unavailable++;
      return;
    }
    totals.cued++;
    if (this.roll() < person.slip) totals.missed++;
    else if (hands.press(pad, 'timed')) totals.timed++;
  }
  answer(tick, hands) {
    let wait = false;
    for (const [i, cue] of this.watched.entries()) {
      if (!cue || cue.answered) continue;
      wait = true;
      this.attempt(i, cue, tick, hands);
    }
    return wait;
  }
  reset() {
    this.clear(0, this.latest);
    this.clear(1, this.latest);
  }
}
