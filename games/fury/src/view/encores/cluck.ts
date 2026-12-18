import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { pictureOf, stuntProp } from '../gear/acts';
import { costumePath } from '../players/program';
import { Encore } from './duet';

/** One golden arse grenade. The shell and the hatchling separate on impact. */
class Chick {
  private readonly index: number;
  private readonly bomb: Sprite;
  private readonly shell: Sprite;
  private readonly runner: Container;
  private readonly jaw: Sprite;
  private readonly head: Container;
  private readonly left: Sprite;
  private readonly right: Sprite;

  constructor(art: FuryArt, lane: Container, index: number) {
    this.index = index;
    this.bomb = stuntProp(art, 'cluck', lane, 4, 56, 'grenade');
    this.shell = stuntProp(art, 'cluck', lane, 5, 47, 'eggshell');
    this.runner = new Container({
      label: index === 0 ? 'firstborn' : 'sibling',
    });
    lane.addChild(this.runner);
    this.left = stuntProp(art, 'cluck', this.runner, 8, 25, 'claw');
    this.right = stuntProp(art, 'cluck', this.runner, 8, 26, 'talon');
    this.left.anchor.set(0.56, 0.12);
    this.right.anchor.set(0.56, 0.12);
    stuntProp(art, 'cluck', this.runner, 7, 50, 'chick').x = 17;
    this.head = new Container({ label: 'pecker' });
    this.runner.addChild(this.head);
    // Separate the teeth at the dark gap and hinge them just behind the tongue.
    const page = costumePath('cluck');
    this.jaw = pictureOf(art.frame(page, 288, 236, 114, 52), 52 * 0.43);
    this.jaw.label = 'underbite';
    this.jaw.anchor.set(84 / 114, 2 / 52);
    const skull = pictureOf(art.frame(page, 288, 144, 144, 97), 97 * 0.43);
    skull.anchor.set(84 / 144, 94 / 97);
    this.head.addChild(this.jaw, skull);
  }

  private run(
    t: number,
    x: number,
    y: number,
    hatch: number,
    tap: number,
    henY: number,
  ) {
    const gait = Math.sin(54 * t + this.index * 2);
    const bite = Math.max(0, tap, gait);
    const hop = Math.abs(gait);
    const catchUp = this.index === 0 ? ease.smoothstep((t - 0.745) / 0.138) : 0;
    const p = this.runner;
    p.visible = hatch >= 0;
    const launch = Math.sin(Math.PI * ease.linear(hatch / 0.18));
    // Pivot the mob in staggered order. Each chick points its jaw down its own lane.
    const roll = ease.smoothstep((t - 0.433 - this.index * 0.052) / 0.094);
    const width = (roll < 0.5 ? -1 : 1) * (1 - 2.04 * roll * (1 - roll));
    const runY = y - 19 * launch - 7 * hop;
    p.position.set(x, runY + (henY + 22 - runY) * catchUp);
    const scale =
      (1 - 0.12 * this.index) * (0.4 + 0.6 * ease.outBack(hatch / 0.075));
    p.scale.set(scale * (1 + 0.1 * bite) * width, scale * (1 - 0.09 * bite));
    p.rotation = (0.11 * gait + 0.26 * launch) * width;
    this.left.position.set(9, 11 - hop * 2);
    this.right.position.set(24, 10 + hop * 2);
    this.left.rotation = 0.95 * gait;
    this.right.rotation = -0.95 * gait;
    this.head.position.set(4 - 8 * bite, 3 - 6 * hop);
    this.head.rotation = -0.12 + 0.25 * bite + 0.24 * catchUp;
    this.jaw.rotation = 0.57 * bite;
    this.jaw.y = -3.4 * bite;
  }

  /** Stagger the hatch, then let the flock run down the hen on the return. @hot */
  pose(
    t: number,
    x: number,
    rise: number,
    hen: Container,
    tap: number,
    span: number,
  ) {
    const i = this.index;
    const hatch = t - 0.212 - 0.089 * i;
    const flight = ease.linear((hatch + 0.202) / 0.202);
    const crack = ease.linear(hatch / 0.24);
    const turn = ease.smoothstep((t - 0.43) / 0.19);
    const row =
      x + i * (Math.min(38, (span - 44 - x) * 0.5) * turn - 38 * (1 - turn));
    const y =
      -36 - rise + (i === 1 ? -39 : 0) + (i - 1) * 74 * turn * (1 - turn);
    this.bomb.visible = hatch < 0 && flight > 0;
    this.bomb.position.set(
      hen.x - 28 + (row - hen.x + 28) * flight,
      hen.y + 16 + (y - hen.y - 16) * flight * flight,
    );
    this.bomb.rotation = flight * 1.4 - 0.96;
    this.bomb.setSize(64 * ease.outBack(flight * 3));
    this.shell.visible = hatch >= 0 && crack < 1;
    this.shell.position.set(
      Math.min(span - 25, row + crack * 52),
      y + 18 + 21 * crack * (2 * crack - 1),
    );
    this.shell.rotation = crack * 5.8;
    this.shell.alpha = 1 - crack * crack;
    this.run(t, row, y, hatch, tap, hen.y);
  }
}

class Brood {
  private readonly lane: Container;
  private readonly body = new Container({ label: 'mother' });
  private readonly angry: Sprite;
  private readonly shout: Sprite;
  private readonly rear: Sprite;
  private readonly leg: Sprite;
  private readonly foot: Sprite;
  private readonly fist: Sprite;
  private readonly flock: Chick[] = [];
  private readonly egg: Sprite;
  private readonly mess: Sprite;
  private readonly plume: Sprite[] = [];

  constructor(art: FuryArt, lane: Container) {
    this.lane = lane;
    lane.addChild(this.body);
    const wear = (i: number, h: number, label: string) =>
      stuntProp(art, 'cluck', this.body, i, h, label);
    this.rear = wear(3, 84, 'rear wing');
    this.rear.anchor.set(0.2, 0.54);
    this.rear.scale.x *= -1;
    this.foot = wear(8, 46, 'kick');
    this.leg = wear(8, 41, 'spurs');
    this.leg.anchor.set(0.6, 0.12);
    this.foot.anchor.set(0.6, 0.12);
    this.foot.position.set(14, 14);
    this.leg.position.set(-8, 13);
    wear(0, 94, 'cape');
    this.fist = wear(3, 95, 'knuckles');
    this.fist.anchor.set(0.8, 0.4);
    this.angry = wear(1, 96, 'hen');
    this.shout = wear(2, 94, 'shriek');
    this.egg = stuntProp(art, 'cluck', lane, 11, 67, 'flying egg');
    this.mess = stuntProp(art, 'cluck', lane, 10, 98, 'omelette');
    for (let i = 2; i >= 0; i--) this.flock.push(new Chick(art, lane, i));
    for (let i = 0; i < 5; i++) {
      this.plume.push(stuntProp(art, 'cluck', lane, 9, 31 + 4 * i, 'feather'));
    }
  }

  private brood(t: number, x: number, tap: number, pluck: number) {
    const flutter = Math.sin(t * 34);
    const lift = Math.sin(Math.PI * ease.linear(t / 0.48));
    const ruffle = ease.outCubic(t / 0.14);
    const k = 0.73 + 0.27 * ruffle;
    const panic = Math.max(tap, pluck);
    const dash = 109 + 0.28 * (x - 94);
    this.body.position.set(
      dash - 8 * tap + 21 * pluck,
      -140 - 14 * lift - 5 * flutter - 17 * pluck,
    );
    this.body.rotation = 0.16 - 0.36 * pluck + 0.08 * flutter + 0.14 * tap;
    this.body.scale.set(
      k * (1 + 0.11 * tap),
      k * (1 - 0.12 * tap + 0.09 * pluck),
    );
    this.leg.rotation = -0.48 + 0.82 * flutter;
    this.foot.rotation = 0.48 - 0.74 * flutter;
    this.rear.position.set(-19, -5);
    this.rear.rotation = 0.43 + 0.68 * flutter + 0.41 * tap;
    this.angry.visible = panic < 0.52 && t < 0.72 && (t < 0.21 || t > 0.33);
    this.shout.visible = !this.angry.visible;
    this.angry.position.set(23, -47 + 4 * flutter);
    this.angry.rotation = 0.19 * flutter;
    this.shout.position.set(25 + 6 * panic, -48 - 5 * panic);
    this.shout.rotation = -0.32 * panic;
  }

  private punch(t: number, x: number, rise: number, tap: number) {
    // Pin the knuckles through the hen's lean and squash, but keep her face in front.
    const recoil = ease.outBack((t - 0.48) / 0.225);
    const dx = x - this.body.x + (this.body.x + 70 - x) * recoil;
    const dy =
      -51 - rise - this.body.y + (this.body.y + 50 + rise - 6 * tap) * recoil;
    const c = Math.cos(this.body.rotation);
    const s = Math.sin(this.body.rotation);
    const hx = (c * dx + s * dy) / this.body.scale.x;
    const hy = (c * dy - s * dx) / this.body.scale.y;
    const armX = hx - 4;
    const armY = hy;
    const beam = Math.sqrt(armX * armX + armY * armY);
    this.fist.position.set(hx, hy);
    this.fist.rotation = Math.atan2(armY, armX) + 0.2 - 0.25 * tap;
    this.fist.setSize(beam * 1.31 + 12, 77 + 19 * tap);
  }

  private fry(t: number, x: number, rise: number) {
    const fire = ease.linear((t - 0.24) / 0.32);
    const yolk = ease.linear((t - 0.56) / 0.23);
    const arc = 4 * fire * (1 - fire);
    this.egg.visible = fire > 0 && fire < 1;
    this.egg.position.set(
      x + (this.body.x + 52 - x) * (1 - fire) + 42 * arc,
      -43 - rise + (this.body.y + 31 + rise) * (1 - fire) - 44 * arc,
    );
    this.egg.rotation = -0.82 + 1.67 * fire;
    this.egg.setSize(28 + 46 * ease.outQuad(fire));
    this.mess.visible = yolk > 0 && yolk < 1;
    this.mess.position.set(x, -42 - rise);
    this.mess.rotation = 0.24 - 1.3 * yolk;
    this.mess.setSize(126 * ease.outBack(yolk * 3), 69 + 47 * yolk);
    this.mess.alpha = 1 - ease.inQuad(yolk);
  }

  private moult(t: number) {
    for (let i = 0; i < this.plume.length; i++) {
      const feather = this.plume[i];
      if (!feather) continue;
      const p = ease.linear((t - 0.756 - 0.019 * i) / 0.18);
      feather.visible = p > 0 && p < 1;
      feather.position.set(
        this.body.x - 16 + (i * 51 - 102) * p,
        this.body.y + 16 - 4 * p * (1 - p) * (74 + i * 17),
      );
      feather.rotation = 6 * p + i * 2;
      feather.alpha = 1 - ease.inCubic(p);
    }
  }

  /** The fist holds the outward line until the fuses go. The chicks cover its retreat. @hot */
  pose(t: number, x: number, rise: number, tap: number, span: number) {
    this.lane.alpha = Math.min(1, 0.5 + t * 18, (1 - t) * 15);
    const pluck = ease.smoothstep((t - 0.76) / 0.11);
    this.brood(t, x, tap, pluck);
    this.punch(t, x, rise, tap);
    this.fry(t, x, rise);
    for (let i = 0; i < this.flock.length; i++)
      this.flock[i]?.pose(t, x, rise, this.body, tap, span);
    this.moult(t);
  }
}

/** A clutch of golden eggs hatches into the hen's worst nightmare. */
export class Motherclucker extends Encore {
  constructor(decor: Container, art: FuryArt) {
    super(decor, art, 'motherclucker', Brood);
  }
}
