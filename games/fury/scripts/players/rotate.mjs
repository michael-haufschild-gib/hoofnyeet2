import { FOOTWORK } from '../../src/sim/footwork.ts';

/** A practiced player's recollection of the show titles seen in this run. */
export class MobileRotation {
  titles = [];
  entry = [];
  misses = new Map();
  changing = false;
  stop = -1;
  enter(stop) {
    if (this.stop === stop) {
      this.titles = this.entry.slice();
      return;
    }
    this.stop = stop;
    this.entry = this.titles.slice();
    this.misses.clear();
    this.changing = false;
  }
  seen(index) {
    this.titles.push(index);
    if (this.titles.length > FOOTWORK.length) this.titles.shift();
    this.misses.clear();
    this.changing = false;
  }
  silence(index) {
    const count = (this.misses.get(index) ?? 0) + 1;
    this.misses.set(index, count);
    if (count !== 2) return false;
    this.changing = true;
    return true;
  }
  // Start at the public suggestion. If it fails twice, prefer the longest unseen show.
  choose(known, start, resting) {
    let best = -1;
    let oldest = this.titles.length;
    for (let i = 0; i < known; i++) {
      const index = (start + i) % known;
      if (resting.includes(FOOTWORK[index].code)) continue;
      if ((this.misses.get(index) ?? 0) >= 2) continue;
      const last = this.titles.lastIndexOf(index);
      if (last < 0) return index;
      if (last < oldest) {
        best = index;
        oldest = last;
      }
    }
    return best;
  }
}
