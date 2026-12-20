import { FOOTWORK } from '../../src/sim/footwork.ts';

// Once repeats start losing cover, save the short right-hand starter for the entrance.
const OPEN_FROM = 40;
const SECOND = 1;

/** A numbered rotation learned in order. Check the next page on Pause and keep it across doors. */
export class MobileSetlist {
  changing = true;
  stop = -1;
  cursor = 0;
  bookmark = 0;
  entrance = false;
  opening = false;

  enter(stop) {
    if (this.stop === stop) this.cursor = this.bookmark;
    else this.bookmark = this.cursor;
    this.stop = stop;
    this.entrance = stop >= OPEN_FROM;
  }

  choose(known, _tip, resting) {
    this.opening =
      this.entrance &&
      known > SECOND &&
      !resting.includes(FOOTWORK[SECOND].code);
    this.entrance = false;
    if (this.opening) return SECOND;
    for (let i = 0; i < known; i++) {
      const index = (this.cursor + i) % known;
      if (this.stop >= OPEN_FROM && index === SECOND) continue;
      if (!resting.includes(FOOTWORK[index].code)) return index;
    }
    return -1;
  }

  seen(index) {
    if (!this.opening) this.cursor = index + 1;
  }

  silence(index) {
    this.seen(index);
    return true;
  }
}
