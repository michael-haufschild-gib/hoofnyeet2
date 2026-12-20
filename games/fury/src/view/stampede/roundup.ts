import { Container, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { actorDef } from '../../sim/content/roster';
import type { Layout } from '../stage';
import { HangTime } from './hang';
import { stuntProp } from '../gear/acts';
import { laneDepth, laneRise } from '../players/runway';

const SPOKES = 6;
const CIRCLE = Math.PI * 2;
const SPILL = 0.44;
type Casualty = Extract<FuryEvent, { type: 'kill' }>;

/** A stolen rib flies first. The unfortunate animal is still hanging onto it. */
class Spoke {
  readonly view = new Container({ label: 'passenger', visible: false });
  private readonly face = new Sprite();
  private readonly bone: Sprite;
  private readonly hang: HangTime;
  private blood = 0;
  private caught = -1;
  private thrown = -1;
  private startX = 0;
  private startY = 0;
  private heading: Side = 1;
  private angle = 0;

  constructor(art: FuryArt) {
    this.bone = stuntProp(art, 'bonebroth', this.view, 7, 42, 'loose change');
    this.face.anchor.set(0.5, 0.52);
    this.view.addChild(this.face);
    this.hang = new HangTime(art);
  }

  enter(art: FuryArt, victim: Casualty, time: number, span: number) {
    this.caught = time;
    this.blood = actorDef(victim.actor).blood;
    this.thrown = -1;
    const texture = art.actor(victim.actor);
    this.face.texture = texture;
    const h = 50 / Math.max(1, texture.height, texture.width * 0.8);
    this.face.scale.set(h * victim.side, h);
    const depth = laneDepth(span, Math.abs(victim.x));
    this.startX = victim.x - victim.side * depth;
    this.startY = -47 - victim.y - laneRise(depth);
  }

  seated(time: number) {
    return this.caught >= 0 && this.thrown < 0 && time - this.caught >= 0.14;
  }

  lift(index: number, seats: number, side: Side) {
    this.hang.catch(this.view, index, seats, side, this.blood);
  }

  suspended(layout: Layout, age: number) {
    return this.hang.pose(this.view, this.face, this.bone, layout, age);
  }

  flying(time: number) {
    return this.thrown >= 0 && time - this.thrown < SPILL;
  }

  toss(time: number, side: Side) {
    if (
      !this.view.visible ||
      this.caught < 0 ||
      this.thrown >= 0 ||
      time - this.caught < 0.32
    )
      return false;
    this.thrown = time;
    this.heading = side;
    this.startX = this.view.x;
    this.startY = this.view.y;
    this.angle = this.view.rotation;
    return true;
  }

  private off(time: number, span: number) {
    const t = ease.linear((time - this.thrown) / SPILL);
    const x = this.startX + (this.heading * (span + 60) - this.startX) * t;
    this.view.position.set(x, this.startY - 372 * t * (1 - t) - 19 * t);
    this.view.rotation = this.angle + this.heading * 9 * t;
    this.view.scale.set(1 - 0.55 * t * t);
    if (t >= 1) this.clear();
  }

  wind(
    time: number,
    angle: number,
    x: number,
    y: number,
    span: number,
    depart: number,
  ) {
    if (this.caught < 0) return;
    if (this.thrown >= 0) return this.off(time, span);
    this.view.visible = true;
    const age = Math.max(0, time - this.caught);
    const t = ease.outCubic(age / 0.38);
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const r = 35 + Math.sin(angle * 3) * 4;
    const u = this.startX + (x + r * dx - this.startX) * t;
    const v = this.startY + (y + r * dy - this.startY) * t - 154 * t * (1 - t);
    this.view.position.set(u, v);
    this.view.rotation = angle + Math.PI / 2 + 3.1 * (1 - t);
    this.view.scale.set(ease.outBack(age / 0.12) * (1 + 0.18 * dy));
    this.view.alpha = 1 - ease.linear((depart - 0.39) / 0.17);
    this.bone.rotation = 0.35 * Math.cos(age * 17);
    this.bone.position.set(0, 14 + 11 * (1 - t));
    this.face.visible = t > 0.16;
    this.face.y = 18 * (1 - t);
    this.face.rotation = -0.38 * Math.sin(age * 26);
  }

  clear() {
    this.view.visible = false;
    this.hang.clear();
    this.face.texture = Texture.EMPTY;
    this.thrown = -1;
    this.caught = -1;
  }
}

/** A fixed six seats, even if the crew sends a whole level through the wheel. */
export class Roundup {
  readonly view = new Container({ label: 'cavalry wheel' });
  private readonly riders: Spoke[] = [];
  private readonly hub: Sprite;
  private cursor = 0;
  private count = 0;
  private roll = 0;
  private pivot = 0;
  private changed = -9;
  private origin = 0;
  private direction: Side = -1;
  private pitched = -9;

  constructor(art: FuryArt) {
    this.hub = stuntProp(art, 'bonebroth', this.view, 2, 61, 'coffin hub');
    this.hub.visible = false;
    for (let i = 0; i < SPOKES; i++) {
      const spoke = new Spoke(art);
      this.view.addChild(spoke.view);
      this.riders.push(spoke);
    }
  }

  /** Fill the row from real victims in the order they were knocked out. */
  feed(art: FuryArt, victim: Casualty, time: number, span: number) {
    if (!this.count) this.pivot = time;
    for (let i = 0; i < SPOKES; i++) {
      const rider = this.riders[this.cursor];
      this.cursor = (this.cursor + 1) % SPOKES;
      if (!rider || rider.flying(time)) continue;
      rider.enter(art, victim, time, span);
      break;
    }
    this.count++;
  }

  private centre(time: number) {
    const change = ease.smoothstep((time - this.changed) / 0.31);
    return this.origin + (this.direction - this.origin) * change;
  }

  private rotation(time: number) {
    return this.roll + this.direction * (time - this.pivot) * 7;
  }

  /** Putting the brakes on flings one of the older passengers through the scenery. */
  steer(s: FuryState, layout: Layout, side: Side) {
    const { time } = s;
    if (this.direction === side) return;
    if (time - this.pitched > 0.44 && this.count > 2) {
      // Seat counts must agree even if a hitch swallowed the passenger's first draw.
      this.pose(s, time, layout, 0);
      for (const rider of this.riders) {
        if (rider.toss(time, this.direction)) {
          this.pitched = time;
          break;
        }
      }
    }
    this.origin = this.centre(time);
    this.roll = this.count ? this.rotation(time) : 0;
    this.pivot = time;
    this.changed = time;
    this.direction = side;
  }

  private forward(s: FuryState, side: Side, span: number, depart: number) {
    for (const m of s.missiles) {
      if (m.kind === 'wheel' && m.side === side)
        return side * (m.d - laneDepth(span, m.d));
    }
    return side * (span + 112) * ease.linear(depart / 0.41);
  }

  /** Only passengers already in their seats can lift. New victims keep their normal exit. */
  lift(s: FuryState, layout: Layout, side: Side) {
    let seats = 0;
    for (const rider of this.riders) if (rider.seated(s.time)) seats++;
    if (seats < 4) return false;
    this.pose(s, s.time, layout, 0);
    let slot = 0;
    for (const rider of this.riders)
      if (rider.seated(s.time)) rider.lift(slot++, seats, side);
    return true;
  }

  /** Remain behind the kicks until the two halves part. @hot */
  pose(s: FuryState, time: number, layout: Layout, depart: number, age = -1) {
    const span = layout.span;
    if (!this.count) return;
    const change = this.centre(time);
    const x = change * Math.min(213, span - 77);
    const y = -64 - (1 - change * change) * 87 - 4 * Math.sin(16 * time);
    const roll = this.rotation(time);
    this.hub.visible = age < 0 && this.count >= 3 && depart < 0.105;
    this.hub.position.set(x, y);
    this.hub.rotation = roll;
    this.hub.alpha = 1 - ease.linear(depart / 0.105);
    const lead = ease.outCubic(depart / 0.12);
    const left = this.forward(s, -1, span, depart);
    const right = this.forward(s, 1, span, depart);
    for (let i = 0; i < this.riders.length; i++) {
      const target = i % 2 === 0 ? left : right;
      const angle = roll + (i * CIRCLE) / SPOKES;
      const rider = this.riders[i];
      if (age >= 0 && rider?.suspended(layout, age)) continue;
      rider?.wind(time, angle, x + (target - x) * lead, y, span, depart);
    }
  }

  /** Drop any borrowed world portraits before their textures go away. */
  clear() {
    for (const rider of this.riders) rider.clear();
    this.count = 0;
    this.cursor = 0;
    this.hub.visible = false;
    this.direction = -1;
    this.roll = 0;
    this.origin = 0;
    this.changed = -9;
    this.pitched = -9;
    this.pivot = 0;
  }
}
