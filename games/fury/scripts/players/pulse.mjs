import { MOBILE_HZ } from './people.mjs';

/** Baseline alternating or repeated taps with fatigue, occasional pairs and brief breaks. */
export class MobilePulse {
  next = 0;
  breather = 0;
  constructor(person, roll) {
    this.person = person;
    this.roll = roll;
    this.last = person.lead;
  }

  reset(now) {
    this.next = now;
    this.breather = now + Math.round(MOBILE_HZ * (2 + this.roll() * 3));
  }

  pause(tick, load) {
    if (tick < this.breather) return false;
    this.breather = tick + Math.round(MOBILE_HZ * (1.9 + this.roll() * 3.8));
    if (this.roll() >= this.person.stop + load * 0.08) return false;
    this.next = tick + Math.round(MOBILE_HZ * (0.23 + this.roll() * 1.17));
    return true;
  }

  pulse(tick, hands) {
    if (tick < this.next) return;
    const { person, roll } = this;
    const load = hands.load();
    if (this.pause(tick, load)) return;
    const rate = person.rate * (1 - person.fatigue * load);
    const scatter = 1 + person.jitter * (2 * roll() - 1);
    const attack = roll() < person.pulse ? 1 - this.last : this.last;
    const hand = attack ? 'R' : 'L';
    if (!hands.press(hand, 'mash')) return;
    this.last = attack;
    const other = attack ? 'L' : 'R';
    const paired = roll() < person.pair && hands.press(other, 'mash');
    this.next =
      Math.max(tick - person.frame, this.next) +
      (MOBILE_HZ * scatter * (paired ? 2 : 1)) / rate;
  }

  demolition(side, tick, hands) {
    if (!side || tick < this.next) return;
    const target =
      this.person.cohort === 'speedrunner' ? side : this.last ? -1 : 1;
    const correct = this.roll() >= this.person.slip;
    const pad = (target === 1) === correct ? 'R' : 'L';
    const rate = this.person.rate * (1 - this.person.fatigue * hands.load());
    if (!hands.press(pad, 'demolition')) return;
    this.last = Number(pad === 'R');
    this.next = tick + (MOBILE_HZ * (0.9 + 0.4 * this.roll())) / rate;
  }
}
