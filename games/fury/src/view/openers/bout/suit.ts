import { Container, Graphics, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { PERCH } from '../../../sim/combat/blast';
import type { BossActor } from '../../../sim/content/bosses';
import type { BossBout } from '../../../sim/types/fight';
import type { Enemy, FuryState } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { pictureOf, stuntProp } from '../../gear/acts';

type Suit = Extract<BossBout, { kind: 'suit' }>;
type Limb = 'left' | 'right';
type Point = { x: number; y: number };
const INK = 0x31152b;

function stitches() {
  const limb = new Graphics({ label: 'sutures' })
    .roundRect(-7, -12, 90, 24, 10)
    .fill(0xb22942)
    .stroke({ color: INK, width: 5 })
    .roundRect(-2, -9, 74, 7, 3)
    .fill(0xff8a73);
  for (let x = 9; x <= 60; x += 16)
    limb
      .poly([x, -12, x + 6, -12, x + 2, 12, x - 4, 12])
      .fill(0xffeca6)
      .stroke({ color: INK, width: 2 });
  return limb;
}

// The lip wraps round the stolen portrait. Both cuffs end at local +34.
function hem(high: boolean) {
  const patch = new Graphics({ label: high ? 'upper hook' : 'ankle hook' })
    .ellipse(0, 4, 36, 32)
    .fill(high ? 0x951548 : 0x373789)
    .stroke({ color: INK, width: 5 });
  return patch
    .moveTo(-22, 25)
    .quadraticCurveTo(23, 44, 36, -3)
    .lineTo(36, 15)
    .quadraticCurveTo(13, 48, -23, 33)
    .closePath()
    .fill(0xf7cd52)
    .stroke({ color: INK, width: 3 });
}

class Patchwork {
  readonly joint = stitches();
  readonly tip = new Container();
  private readonly picture;
  private readonly lining;
  private readonly skull;
  private readonly high;
  private readonly home;
  private torn?: number;
  private sprint = false;
  private recoil = 38;
  private x = 0;
  private y = 0;
  private readonly side;

  constructor(art: FuryArt, layer: Container, side: Limb) {
    this.side = side;
    this.high = side === 'left';
    this.tip.label = this.high ? 'left sleeve' : 'right sleeve';
    layer.addChild(this.joint, this.tip);
    this.tip.addChild(hem(this.high));
    this.skull = art.cutout('bonebroth', 0);
    this.lining = this.high ? this.skull : art.cutout('bonebroth', 4);
    this.picture = this.tip.addChild(pictureOf(this.lining, 68));
    this.picture.label = 'borrowed face';
    this.home = this.high ? 44 : -37;
  }

  borrow(texture: Texture | undefined) {
    const portrait = this.picture;
    portrait.texture = texture ?? this.lining;
    const size =
      70 / Math.max(1, portrait.texture.width, portrait.texture.height);
    portrait.scale.set(size);
    portrait.y = -7;
    if (!texture && !this.high) {
      // Even the spare ribs need a head to run away with.
      portrait.y = 3;
      const head = this.tip.addChild(pictureOf(this.skull, 54));
      head.label = 'spare skull';
      head.position.set(3, -20);
      head.scale.x *= -1;
      head.rotation = 0.28;
    }
  }

  private raise(age: number, length: number, shoulder: number) {
    const hoist = ease.smoothstep((age - (this.high ? 0 : 0.08)) / 0.26);
    const wind = Math.sin(Math.PI * ease.linear(length / 115));
    const extend = ease.smoothstep(length / 115);
    const level = this.high ? -68 : -38;
    const hook = this.high ? -107 - 36 * wind : -64 + 28 * wind;
    const x = this.home + (length - 34 - this.home) * extend;
    const y = hook + (level - hook) * extend;
    const opening = ease.smoothstep(age / 0.12);
    this.tip.position.set(x, -11 + (y + 11) * hoist);
    this.tip.scale.set(opening, Math.min(opening, 0.23 + 0.77 * hoist));
    this.picture.rotation = (this.high ? -1 : 1) * (1 - hoist + wind * 0.7);
    const arm = this.joint;
    arm.position.set(this.high ? 6 : -45, shoulder);
    const dx = x - arm.x,
      dy = this.tip.y - arm.y;
    arm.rotation = Math.atan2(dy, dx);
    arm.scale.set(Math.hypot(dx, dy) / 76, hoist);
  }

  private rip(time: number, b: Suit, active: Limb, from: number) {
    if (this.torn !== undefined) return;
    this.torn = b.hit >= 0 ? b.hit : time;
    const paid = active === this.side;
    this.sprint = b.move === 'bare' && paid;
    this.recoil = paid ? 38 : -43;
    this.raise(1, paid ? from : 0, 0);
    this.x = this.tip.x;
    this.y = this.tip.y;
  }

  private tumble(age: number, length: number) {
    const loose = ease.smoothstep(age / 0.18);
    const y = this.y + (-42 - this.y) * loose;
    // A launched pair must peel apart. Only the striking cuff gets the legs.
    const fold = this.x + (this.recoil - this.x) * loose;
    this.tip.position.set(Math.min(fold, Math.max(38, length - 34)), y);
    this.joint.visible = false;
    this.picture.rotation = -0.75 * loose;
    if (this.sprint) return;
    const fly = ease.linear((age - 0.12) / 0.42);
    this.tip.x -= fly * 175;
    this.tip.y -= 285 * fly * (1 - fly);
    this.tip.rotation = -4.8 * fly;
    this.tip.alpha = 1 - ease.smoothstep((fly - 0.7) / 0.3);
    this.tip.visible = fly < 1;
  }

  sag(time: number) {
    return this.torn === undefined
      ? 0
      : ease.outBack((time - this.torn) / 0.27);
  }

  pose(
    b: Suit,
    active: Limb,
    e: Enemy,
    time: number,
    age: number,
    length: number,
    shoulder: number,
  ) {
    if (b[this.side]) {
      this.raise(age, active === this.side ? length : 0, shoulder);
      return -1;
    }
    this.rip(time, b, active, PERCH - (e.shove?.from ?? e.d));
    const elapsed = Math.max(0, time - (this.torn ?? time));
    if (this.tip.visible) this.tumble(elapsed, length);
    return this.sprint ? elapsed : -1;
  }
}

/** Two mouths take turns leading the swing. The last one keeps the trousers. */
export class BorrowedSuit {
  private readonly view = new Container({
    label: 'secondhand suit',
    visible: false,
  });
  private readonly left;
  private readonly right;
  private readonly legs = new Container({ label: 'walkout' });
  private readonly near;
  private readonly far;
  private readonly stump;
  private readonly shoulder;
  private last: Limb = 'left';
  private roll = 0;
  private readonly rig;

  constructor(art: FuryArt, root: Container, rig: Container, actor: BossActor) {
    this.rig = rig;
    this.shoulder = actor === 'widow' ? -105 : -94;
    root.addChild(this.view);
    this.view.addChild(this.legs);
    this.far = stuntProp(art, 'bonebroth', this.legs, 5, 55, 'left shoe');
    this.near = stuntProp(art, 'bonebroth', this.legs, 5, 55, 'right shoe');
    this.near.anchor.set(0.5, 0.11);
    this.far.anchor.set(0.5, 0.11);
    this.far.tint = 0xc88d89;
    this.far.x = -9;
    this.near.x = 9;
    this.stump = stuntProp(art, 'bonebroth', this.view, 3, 82, 'last bone');
    this.stump.anchor.set(0.87, 0.5);
    this.left = new Patchwork(art, this.view, 'left');
    this.right = new Patchwork(art, this.view, 'right');
  }

  /** The ticket owns only two borrowed textures, never either fallen actor. */
  borrow(left: Texture | undefined, right: Texture | undefined) {
    this.left.borrow(left);
    this.right.borrow(right);
  }

  // One pair of borrowed shoes. The knees skitter under the coat, then
  // crouch under the last cuff and bolt with it in the very same stride.
  private crouch(age: number, length: number, elapsed: number) {
    const low = ease.smoothstep(elapsed / 0.18);
    const step = Math.sin(age * 17) * (1 - low);
    const hip = 12 + 17 * ease.smoothstep(length / 115);
    this.legs.position.set(hip + (33 - hip) * low, -46 + 18 * low);
    this.legs.scale.y =
      ease.smoothstep((age - 0.08) / 0.24) * (0.86 - 0.31 * low);
    this.legs.visible = this.legs.scale.y > 0;
    this.near.rotation = 0.64 * step;
    this.far.rotation = -this.near.rotation;
  }

  private run(tip: Container, age: number) {
    this.legs.visible = age < 1.02;
    if (!tip.visible) return;
    const stride = Math.sin(age * 22);
    const stand = ease.smoothstep(age / 0.14);
    tip.position.set(
      38 +
        45 * ease.outQuad(age / 0.28) -
        400 * ease.inQuad((age - 0.29) / 0.73),
      -42 - (18 + Math.abs(stride) * 9) * stand,
    );
    tip.rotation = (0.3 + 0.12 * stride) * stand;
    tip.alpha = 1 - ease.smoothstep((age - 0.8) / 0.22);
    tip.visible = this.legs.visible;
    this.legs.position.set(tip.x - 5, tip.y + 14);
    this.legs.scale.y = 0.55 + 0.45 * stand;
    this.legs.alpha = tip.alpha;
    this.near.rotation = 0.95 * stride;
    this.far.rotation = -this.near.rotation;
  }

  private poke(age: number, length: number, contact: Point, e: Enemy) {
    const lift = ease.smoothstep(age / 0.19);
    this.stump.visible = lift > 0;
    if (!this.stump.visible) return;
    this.stump.position.set(Math.max(length, 66), -52);
    this.stump.scale.x =
      (Math.max(length, 66) - 8) / (0.8 * this.stump.texture.width);
    this.stump.scale.y = (82 * lift) / this.stump.texture.height;
    contact.x = -e.side * this.stump.x;
    contact.y = this.stump.y;
  }

  private bare(
    b: Suit,
    elapsed: number,
    e: Enemy,
    length: number,
    contact: Point,
  ) {
    this.stump.visible = false;
    if (b.move === 'bare' && elapsed > 0.16) {
      this.poke(elapsed - 0.16, length, contact, e);
      return;
    }
    const tip = this.last === 'left' ? this.left.tip : this.right.tip;
    if (e.path.type === 'lunge' || e.shove) {
      contact.x = -e.side * (tip.x + 34);
      contact.y = tip.y;
    }
  }

  /** Match the countered limb through recoil, even if the severing beat fell between paints. @hot */
  pose(s: FuryState, e: Enemy, time: number, d: number, contact: Point) {
    const b = e.bout;
    if (b?.kind !== 'suit' || e.path.type === 'arc' || e.ammo) {
      this.view.visible = false;
      this.roll = 0;
      this.rig.rotation = 0;
      return;
    }
    const age = time - e.born - 3 * s.grid.beat;
    this.view.visible = age >= 0;
    this.view.scale.x = -e.side;
    if (b.move !== 'bare') this.last = b.move;
    const length = PERCH - d;
    const l = this.left.pose(b, this.last, e, time, age, length, this.shoulder);
    const r = this.right.pose(
      b,
      this.last,
      e,
      time,
      age,
      length,
      this.shoulder,
    );
    const elapsed = Math.max(l, r);
    if (elapsed <= 0.18) this.crouch(age, length, elapsed);
    else this.run(l >= 0 ? this.left.tip : this.right.tip, elapsed - 0.18);
    this.bare(b, elapsed, e, length, contact);
    this.roll = e.side * 0.15 * (this.left.sag(time) - this.right.sag(time));
    this.rig.rotation = this.roll;
  }

  /** Retire both stitched arms before the portrait itself breaks apart. */
  finish(_time: number, age: number) {
    const left = 1 - ease.smoothstep(age / 0.17);
    this.view.scale.y = left;
    this.view.visible = this.view.visible && left > 0;
    this.rig.rotation = this.roll * left;
  }
}
