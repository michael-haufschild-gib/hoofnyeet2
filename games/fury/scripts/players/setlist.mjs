import { FOOTWORK } from '../../src/sim/footwork.ts';

// Once repeats start losing cover, save the short right-hand starter for the entrance.
const OPEN_FROM = 40;
const SECOND = 1;

function playable(index, known, resting) {
  return (
    index !== undefined &&
    index < known &&
    !resting.includes(FOOTWORK[index].code)
  );
}

/** A numbered rotation learned in order. Check the next page on Pause and keep it across doors. */
export class MobileSetlist {
  changing = true;
  stop = -1;
  cursor = 0;
  bookmark = 0;
  entrance = false;
  opening = false;

  enter(stop, opener) {
    if (this.stop === stop) this.cursor = this.bookmark;
    else this.bookmark = this.cursor;
    this.stop = stop;
    this.opener = opener;
    this.entrance = stop >= OPEN_FROM;
  }

  choose(known, _tip, resting) {
    const next = this.opener;
    this.opener = undefined;
    const entrance = this.entrance;
    this.entrance = false;
    if (playable(next, known, resting)) {
      this.opening = entrance && next === SECOND;
      return next;
    }
    this.opening = entrance && playable(SECOND, known, resting);
    if (this.opening) return SECOND;
    for (let i = 0; i < known; i++) {
      const index = (this.cursor + i) % known;
      if (this.stop >= OPEN_FROM && index === SECOND) continue;
      if (playable(index, known, resting)) return index;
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
