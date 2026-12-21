import { InputChords } from '../../../../packages/platform/src/index.ts';
import { furyRunInput } from '../../src/input.ts';
import { demolitionPads, furyControls } from '../../src/controls.ts';
import { MOBILE_HZ } from './people.mjs';

/** L/P belong to the left hand. R/S belong to the right. */
export const thumbOf = (pad) => (pad === 'L' || pad === 'P' ? 0 : 1);

function buildPads(portrait) {
  const edge = portrait ? 0 : 47;
  const view = {
    width: portrait ? 390 : 844,
    height: portrait ? 844 : 390,
    dpr: 2,
    safe: { left: edge, right: edge, top: portrait ? 47 : 0, bottom: 21 },
  };
  const layout = furyControls(view);
  return {
    arena: layout.pads,
    early: furyControls(view, 'mobile', false).pads,
    prop: demolitionPads(layout),
  };
}

// Effort accumulates per press. Ten idle seconds shed 63% of residual load.
const recover = (finger, tick) =>
  finger.load * Math.exp((finger.down - tick) / (MOBILE_HZ * 10));

function newThumb() {
  return { free: 0, up: null, pad: '', load: 0, down: -MOBILE_HZ };
}

/** Independent finger movement and lift times with the live overlap and release mapping. */
export class MobileThumbs {
  hands = [newThumb(), newThumb()];
  actions = [];
  now = 0;
  edgeAt = 0;
  constructor(person, roll, onEdge) {
    this.person = person;
    this.roll = roll;
    this.onEdge = onEdge;
    this.pads = buildPads(person.orientation === 'portrait');
    this.arena = this.pads.arena;
    const map = furyRunInput(
      () => this.inYard,
      'mobile',
      undefined,
      () => this.arena === this.pads.arena,
    );
    this.chords = new InputChords(map.chords);
  }

  trace(i, down, cancel = false, at = this.now) {
    this.edgeAt = at;
    if (!this.onEdge) return;
    const { pad, context } = this.hands[i];
    const boxes = context === 'demolition' ? this.pads.prop : this.arena;
    const { x, y, w, h } = boxes[pad];
    this.onEdge({
      tick: this.now,
      ms: (at * 1000) / MOBILE_HZ,
      hand: i,
      pad,
      context,
      down,
      cancel,
      x: x + w / 2,
      y: y + h / 2,
    });
  }

  release(i, cancel = false) {
    const f = this.hands[i];
    if (f.up === null) return;
    this.trace(i, false, cancel);
    f.up = null;
    f.free = this.now + this.person.frame;
    const action = this.chords.release(i, cancel);
    if (action !== undefined) this.actions.push(action);
  }

  advance(tick) {
    if (tick < this.now) throw new Error('Mobile clock went backwards');
    this.actions.length = 0;
    this.now = tick;
    for (const [i, f] of this.hands.entries()) {
      if (f.up !== null && f.up <= tick) this.release(i);
    }
  }

  reach(pad) {
    const f = this.hands[thumbOf(pad)];
    const gap = f.pad === pad ? this.person.sameMs : this.person.moveMs;
    return Math.max(this.edgeAt, f.free, f.down + (gap * MOBILE_HZ) / 1000);
  }

  available(pad) {
    const f = this.hands[thumbOf(pad)];
    if (this.person.stamped)
      return f.up === null && this.reach(pad) <= this.now;
    const gap = f.pad === pad ? this.person.sameMs : this.person.moveMs;
    return (
      f.up === null &&
      f.free <= this.now &&
      (this.now - f.down) * 1000 >= gap * MOBILE_HZ
    );
  }

  press(pad, context, pinch = false, due = this.now) {
    if (due > this.now || !this.available(pad)) return false;
    const { now, person } = this;
    // Only the sim sees the rounded step. The chord recogniser gets the original stamp.
    const at = person.stamped ? Math.max(due, this.reach(pad)) : now;
    const i = thumbOf(pad);
    const f = this.hands[i];
    const change = f.pad && f.pad !== pad;
    const scale = (change ? 1.22 : 1) * person.effort;
    f.load = Math.min(
      1,
      recover(f, at) + (scale * 2.3) / (10 * Math.max(6, person.rate)),
    );
    f.down = at;
    f.pad = pad;
    f.context = context;
    const hold = person.snap(MOBILE_HZ * (0.048 + 0.04 * this.roll()));
    // Leave the first pad down for roughly 80 ms so the other thumb can land.
    const overlap = pinch ? person.snap(MOBILE_HZ * 0.08) : 0;
    f.up = now + Math.max(person.frame, hold, overlap);
    const ms = (at * 1000) / MOBILE_HZ;
    this.inYard = context === 'demolition';
    const cancel = this.chords.interruption(ms);
    if (cancel !== undefined) this.actions.push(cancel);
    this.actions.push(this.chords.press(i, pad === 'S' ? 'sDown' : pad, ms));
    this.trace(i, true, false, at);
    return true;
  }

  clear() {
    for (let i = 0; i < 2; i++) this.release(i, true);
    this.chords.clear();
    this.actions.length = 0;
  }

  free() {
    return this.hands.every((f) => f.up === null);
  }

  load() {
    return (
      (recover(this.hands[0], this.now) + recover(this.hands[1], this.now)) / 2
    );
  }
}
