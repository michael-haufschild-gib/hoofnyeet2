import { Container, Point, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { STEP } from '../../sim/tuning';
import type { Enemy, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { headlinerPath } from '../players/program';

/** Live entrance and planted body used to run the feed track out to the hoof. */
export type MillPose = { readonly entrance: number; readonly view: Container };

function gear(view: Container, part: Texture, height: number, label: string) {
  const item = view.addChild(new Sprite(part));
  item.label = label;
  item.anchor.set(0.5);
  item.setSize(height);
  return item;
}

// Preserve the phase at each change of load. A skipped draw must not skip a shove.
class Ratchet {
  private at = 0;
  private phase = 0;
  private thrust = 0;
  private angle = 1;
  private tugAtChange = 0;

  offset(time: number) {
    return this.phase + this.thrust * ease.outQuad((time - this.at) / 0.53);
  }

  turn(time: number) {
    return time * 117 + this.offset(time);
  }

  shove(time: number, pull: number) {
    if (time < this.at) return;
    this.phase = this.offset(time);
    this.angle = this.pawl(time);
    this.tugAtChange = this.tug(time);
    this.at = time;
    this.thrust = pull;
  }

  tug(time: number) {
    const age = time - this.at;
    if (this.thrust <= 0)
      return this.tugAtChange * (1 - ease.outCubic(age / 0.15));
    return (
      this.tugAtChange +
      (78 - this.tugAtChange) * ease.outCubic(age / 0.16) -
      78 * ease.smoothstep((age - 0.18) / 0.42)
    );
  }

  pawl(time: number) {
    const age = time - this.at;
    const turn = this.thrust < 0 ? -1 : 1;
    return (
      this.angle +
      (turn - this.angle) * ease.smoothstep(age / 0.07) +
      (1 - turn) * ease.smoothstep((age - 0.4) / 0.1)
    );
  }
}

class Cleat {
  private readonly bar;
  private readonly arrow;

  constructor(view: Container, steel: Texture, arrow: Texture) {
    this.bar = gear(view, steel, 20, 'roller bed');
    this.arrow = gear(view, arrow, 18, 'ratchet');
  }

  pose(
    x: number,
    start: number,
    end: number,
    pitch: number,
    direction: number,
  ) {
    const left = Math.max(start, x);
    const right = Math.min(end, x + pitch - 2);
    const w = right - left;
    this.bar.visible = w > 0;
    this.arrow.visible = w > 12;
    if (w <= 0) return;
    this.bar.position.set((left + right) * 0.5, -5);
    this.bar.width = w;
    if (!this.arrow.visible) return;
    this.arrow.position.set((left + right) * 0.5, -5);
    this.arrow.scale.x =
      (direction * Math.min(36, w - 8)) / this.arrow.texture.width;
  }
}

function reach(boss: MillPose, e: Enemy, time: number) {
  if (boss.entrance < 1) return ease.smoothstep((boss.entrance - 0.18) / 0.43);
  // The arm winds up under the machine before it clears the pony.
  const path = e.path;
  if (path.type !== 'arc' || path.from * path.to >= 0) return 1;
  const p = (time - path.at) / path.span;
  return ease.smoothstep((Math.abs(p - 0.5) - 0.31) / 0.19);
}

/** The mill powers a real return run at floor height. Its feet never move a combatant. */
export class CombineApron {
  private readonly view = new Container({ label: 'Combine apron' });
  private readonly pin = new Point();
  private readonly drive = new Ratchet();
  private readonly cleats: Cleat[] = [];
  private readonly bed;
  private readonly jack;
  private readonly chain;
  private readonly nose;
  private readonly tail;
  private readonly pawl;
  private readonly upper;
  private pending = -1;
  private hit = -1;
  private change = -1;
  private origin = 0;
  private length = 0;
  private pitch = 0;
  private time = 0;
  private readonly mill;

  constructor(mill: Container, art: FuryArt) {
    this.mill = mill;
    const path = headlinerPath('baler');
    const steel = art.frame(path, 362, 111, 104, 32);
    const paint = art.frame(path, 324, 199, 124, 19);
    const arrow = art.frame(path, 224, 82, 40, 101);
    const tyre = art.frame(path, 576, 0, 288, 288);
    const view = this.view;
    this.bed = gear(view, paint, 24, 'red skirt');
    this.bed.anchor.x = 0;
    this.bed.y = -6;
    this.jack = gear(view, paint, 26, 'feed ram');
    this.jack.anchor.x = 0;
    this.chain = gear(view, steel, 17, 'intake');
    this.chain.anchor.x = 0;
    for (let i = 0; i < 18; i++)
      this.cleats.push(new Cleat(view, steel, arrow));
    this.nose = gear(view, tyre, 32, 'drive wheel');
    this.tail = gear(view, tyre, 32, 'tail pulley');
    this.pawl = gear(view, arrow, 27, 'haul arrow');
    this.upper = gear(view, tyre, 29, 'feed pin');
    // Expose the crowns above the tread, with the axles on its upper edge.
    this.nose.y = this.pawl.y = this.tail.y = -17;
    mill.once('destroyed', () => {
      if (!view.destroyed) view.destroy({ children: true });
    });
  }

  get gulp() {
    return (this.time - this.hit) / 0.69;
  }

  get slip() {
    return this.drive.offset(this.time) / 30;
  }

  get mounted() {
    return this.view.parent !== null;
  }

  /** Returns arrive later than the hoof that launched them. */
  bite(time: number) {
    this.pending = time;
  }

  private respond(s: FuryState, born: number) {
    const now = s.time;
    const connected = (s.pony.connectedTick ?? -1) * STEP;
    const miss = s.pony.lastKick;
    if (connected >= born && connected > this.change) {
      this.change = connected;
      this.drive.shove(connected, -172);
    }
    if (
      miss.grade === 'whiff' &&
      miss.at >= born &&
      miss.at > this.change &&
      miss.at - connected > 0.22
    ) {
      this.change = miss.at;
      this.drive.shove(miss.at, 138);
    }
    if (this.pending > this.hit && now >= this.pending) {
      this.hit = this.pending;
      this.drive.shove(this.hit, -210);
    }
    this.time = now;
  }

  /** Wind out behind the shadows, after the hold has settled the mill on the shoe. */
  place(
    floor: Container,
    s: FuryState,
    boss: MillPose,
    e: Enemy,
    span: number,
  ) {
    if (!this.view.parent) floor.addChildAt(this.view, 0);
    this.respond(s, e.born);
    const amount = reach(boss, e, s.time);
    this.view.visible = amount > 0;
    if (!this.view.visible) return;
    this.view.scale.x = boss.view.x < 0 ? -1 : 1;
    this.align(floor, 1 - ease.smoothstep(amount / 0.14));
    this.length = (this.origin + span - 20 - this.drive.tug(s.time)) * amount;
    this.pitch = Math.max(58, (2 * span + 260) / this.cleats.length);
    this.run(this.length, this.drive.turn(s.time), this.drive.pawl(s.time));
  }

  private align(floor: Container, lift: number) {
    const { pin, view } = this;
    pin.set(-72, 5);
    floor.toLocal(pin, this.mill, pin);
    pin.x *= view.scale.x;
    view.y = lift * pin.y;
    pin.y -= view.y;
    const foot = Math.max(72, pin.x - 60);
    this.origin = foot + (pin.x - foot) * lift;
  }

  private run(length: number, travel: number, direction: number) {
    const end = this.origin;
    const start = end - length;
    const { pin, pitch } = this;
    this.bed.x = start;
    this.bed.width = length;
    this.upper.position.copyFrom(pin);
    this.jack.position.set(end, this.nose.y);
    this.jack.width = Math.hypot(pin.x - end, pin.y - this.nose.y);
    this.jack.rotation = Math.atan2(pin.y - this.nose.y, pin.x - end);
    this.chain.position.copyFrom(this.jack.position);
    this.chain.width = this.jack.width;
    this.chain.rotation = this.jack.rotation;
    this.tail.x = this.pawl.x = start;
    this.nose.x = end;
    this.pawl.scale.x = (direction * 25) / this.pawl.texture.width;
    this.tail.rotation = this.nose.rotation = travel / 20;
    this.upper.rotation = travel / 14;
    const phase = travel - Math.floor(travel / pitch) * pitch;
    for (let i = 0; i < this.cleats.length; i++)
      this.cleats[i]?.pose(
        start + phase + (i - 1) * pitch,
        start,
        end,
        pitch,
        direction,
      );
  }

  /** The final revolution takes the track with it before the engine goes through. */
  fold(age: number) {
    const floor = this.view.parent;
    if (!this.view.visible || !floor) return;
    const f = ease.smoothstep(age / 0.2);
    const lift = ease.smoothstep((age - 0.18) / 0.1);
    this.view.visible = lift < 1;
    this.align(floor, lift);
    this.run(
      this.length * (1 - f),
      this.drive.turn(this.time) - f * 190,
      this.drive.pawl(this.time) * (1 - f) - f,
    );
  }
}
