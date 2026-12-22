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
const SILK = 0x087c87;

function jacket() {
  const trim = { color: INK, width: 4 };
  return new Graphics({ label: 'dinner jacket' })
    .poly([
      -57, -37, -24, -50, 24, -50, 57, -37, 43, 6, 52, 48, 9, 35, 0, 16, -9, 35,
      -52, 48, -43, 6,
    ])
    .fill(SILK)
    .stroke(trim)
    .poly([
      -46, -38, 0, -49, 46, -38, 29, -18, 40, -13, 0, 17, -40, -13, -29, -18,
    ])
    .fill(0x5cecd6)
    .stroke(trim)
    .poly([-23, -45, 23, -45, 0, 15])
    .fill(0xfff9c9)
    .stroke(trim)
    .poly([-24, -45, 0, -37, 24, -45, 22, -20, 0, -29, -22, -20])
    .fill(0xff3144)
    .stroke(trim)
    .circle(0, -33, 7)
    .circle(0, -9, 4)
    .fill(0xffcb3c)
    .stroke(trim);
}

function stitches() {
  const limb = new Graphics({ label: 'sutures' })
    .roundRect(-7, -15, 90, 30, 10)
    .fill(SILK)
    .stroke({ color: INK, width: 5 })
    .roundRect(-2, -9, 74, 7, 3)
    .fill(0x5cecd6);
  for (let x = 9; x <= 60; x += 16)
    limb
      .poly([x, -12, x + 6, -12, x + 2, 12, x - 4, 12])
      .fill(0xffeca6)
      .stroke({ color: INK, width: 2 });
  return limb;
}

// The lip wraps round the stolen portrait. Both cuffs end at local +34.
function hem(high: boolean) {
  return new Graphics({ label: high ? 'upper hook' : 'ankle hook' })
    .poly([-49, 9, -26, 21, 4, 20, 34, 0, 29, 29, 6, 39, -31, 39, -44, 30])
    .fill(SILK)
    .stroke({ color: INK, width: 5 })
    .poly([-47, 10, -20, 20, 4, 18, 33, 2, 31, 14, 8, 27, -23, 30, -46, 21])
    .fill(0xffdc64)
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
  private wrist = 0;
  private x = 0;
  private y = 0;
  private readonly side;

  constructor(art: FuryArt, layer: Container, side: Limb) {
    this.side = side;
    this.high = side === 'left';
    this.tip.label = this.high ? 'left sleeve' : 'right sleeve';
    layer.addChild(this.joint, this.tip);
    this.skull = art.cutout('bonebroth', 0);
    this.lining = this.high ? this.skull : art.cutout('bonebroth', 4);
    this.picture = this.tip.addChild(pictureOf(this.lining, 68));
    this.picture.label = 'borrowed face';
    this.tip.addChild(hem(this.high));
    this.home = this.high ? 54 : -44;
  }

  borrow(texture: Texture | undefined) {
    const portrait = this.picture;
    portrait.texture = texture ?? this.lining;
    const size =
      90 / Math.max(1, portrait.texture.width, portrait.texture.height);
    portrait.scale.set(size);
    portrait.position.set(-11, -10);
    if (!texture && !this.high) {
      // Even the spare ribs need a head to run away with.
      portrait.y = 3;
      const head = this.tip.addChild(pictureOf(this.skull, 54));
      head.label = 'spare skull';
      head.position.set(-7, -23);
      head.scale.x *= -1;
      head.rotation = 0.28;
    }
  }

  private raise(age: number, length: number, shoulder: number) {
    const hoist = ease.smoothstep((age - (this.high ? 0 : 0.08)) / 0.26);
    const wind = Math.sin(Math.PI * ease.linear(length / 115));
    const extend = ease.smoothstep(length / 115);
    const level = this.high ? -68 : -38;
    const wriggle = 9 * Math.sin(age * 7);
    const hook = this.high
      ? -122 - 35 * wind + wriggle
      : -59 + 22 * wind - wriggle;
    const x = this.home + (length - 34 - this.home) * extend;
    const y = hook + (level - hook) * extend;
    const opening = ease.smoothstep(age / 0.12);
    this.tip.position.set(x, -11 + (y + 11) * hoist);
    this.tip.scale.set(opening, Math.min(opening, 0.23 + 0.77 * hoist));
    // Cock the hook beside the lapel. The stolen face stays upright as the wrist turns out.
    this.tip.rotation = this.high ? ((1 - extend) * Math.PI) / 2 : 0;
    this.picture.rotation =
      (this.high ? -1 : 1) * (1 - hoist + wind * 0.7) - this.tip.rotation;
    const arm = this.joint;
    arm.position.set(this.high ? 23 : -23, shoulder);
    const dx = x - arm.x,
      dy = this.tip.y - arm.y;
    arm.rotation = Math.atan2(dy, dx);
    arm.scale.set(Math.hypot(dx, dy) / 76, hoist);
  }

  private rip(time: number, age: number, b: Suit, active: Limb, from: number) {
    if (this.torn !== undefined) return;
    this.torn = b.hit >= 0 ? b.hit : time;
    const paid = active === this.side;
    this.sprint = b.move === 'bare' && paid;
    this.raise(age - (time - this.torn), paid ? from : 0, 0);
    this.x = this.tip.x;
    this.y = this.tip.y;
    this.wrist = this.tip.rotation;
  }

  private tumble(age: number, length: number) {
    const loose = ease.smoothstep(age / 0.18);
    this.joint.visible = false;
    // The last mouth ducks into its collar. The other one corkscrews
    // clear of the owner, even when both tear away in a single paint.
    if (this.sprint) {
      const fold = this.x + (38 - this.x) * loose;
      this.tip.x = Math.min(fold, Math.max(38, length - 34));
      this.tip.y = this.y + (-42 - this.y) * loose;
      this.tip.rotation = this.wrist * (1 - loose);
      this.picture.rotation =
        -0.75 * loose * (1 - ease.smoothstep((age - 0.18) / 0.14)) -
        this.tip.rotation;
      return;
    }
    const fly = ease.linear(age / 0.65);
    const arc = 4 * fly * (1 - fly);
    // The back cuff must clear the shoulder before it can fall out of frame.
    this.tip.x =
      this.x - (this.x + 110) * fly - Math.min(0, this.x) * 0.7 * arc;
    this.tip.y = this.y - (269 + this.y) * arc;
    this.tip.rotation = this.wrist - 5.8 * fly;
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
    this.rip(time, age, b, active, PERCH - (e.shove?.from ?? e.d));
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
  private readonly coat = jacket();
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
    this.far.x = -17;
    this.near.x = 17;
    this.view.addChild(this.coat);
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
    const coat = this.coat;
    const dress = ease.smoothstep(age / 0.24);
    coat.position.set(this.legs.x, -85 + 37 * low + 3 * step);
    coat.scale.set(dress * (1 - 0.34 * low), dress * (1 - 0.44 * low));
    coat.rotation = 0.08 * step;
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
        70 * ease.outQuad(age / 0.28) -
        400 * ease.inQuad((age - 0.37) / 0.65),
      -42 - (18 + Math.abs(stride) * 9) * stand,
    );
    tip.rotation = 0.11 * stride * stand;
    tip.pivot.set(-7 * stand, 72 * stand);
    tip.alpha = 1 - ease.smoothstep((age - 0.8) / 0.22);
    tip.visible = this.legs.visible;
    this.legs.position.set(tip.x - 5, tip.y + 14);
    this.legs.scale.y = 0.55 + 0.45 * stand;
    this.legs.alpha = tip.alpha;
    const coat = this.coat;
    coat.position.set(this.legs.x, this.legs.y - 20);
    coat.scale.set(0.66, 0.56 + 0.12 * stand);
    coat.rotation = 0.16 * stride * stand;
    coat.visible = this.legs.visible;
    coat.alpha = tip.alpha;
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
      const lip = 34 * tip.scale.x;
      contact.x = -e.side * (tip.x + lip * Math.cos(tip.rotation));
      contact.y = tip.y + lip * Math.sin(tip.rotation);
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
