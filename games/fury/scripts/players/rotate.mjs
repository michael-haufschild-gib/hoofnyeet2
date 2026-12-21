import { FOOTWORK } from '../../src/sim/footwork.ts';

/** Walk only the practiced prefix, skipping shows the player remembers as resting. */
export function nextMobilePage(known, start, resting) {
  for (let i = 0; i < known; i++) {
    const index = (i + start) % known;
    if (!resting.includes(FOOTWORK[index].code)) return index;
  }
  return -1;
}

/** Remember mistakes through Again. A familiar short show can restore confidence. */
export class MobilePacing {
  changing = true;
  stop = -1;
  misses = new Map();
  proven = [];
  recover = false;

  constructor(setlist) {
    this.setlist = setlist;
  }

  enter(stop, opener) {
    this.setlist?.enter(stop, opener);
    if (this.stop === stop) return;
    this.stop = stop;
    this.misses.clear();
    this.recover = false;
  }

  seen(index) {
    this.setlist?.seen(index);
    this.misses.delete(index);
    this.recover = false;
    if (!this.proven.includes(index)) {
      this.proven.push(index);
      this.proven.sort((a, b) => FOOTWORK[a].count - FOOTWORK[b].count);
    }
  }

  silence(index) {
    this.setlist?.silence(index);
    const count = (this.misses.get(index) ?? 0) + 1;
    this.misses.set(index, count);
    if (count < 2) return false;
    this.recover = true;
    return true;
  }

  choose(known, start, resting) {
    const skip = resting.slice();
    for (const [index, misses] of this.misses)
      if (misses >= 2) skip.push(FOOTWORK[index].code);
    if (this.recover) {
      const page = this.proven.find(
        (i) => i < known && !skip.includes(FOOTWORK[i].code),
      );
      if (page !== undefined) return page;
    }
    return this.setlist
      ? this.setlist.choose(known, start, skip)
      : nextMobilePage(known, start, skip);
  }
}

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
