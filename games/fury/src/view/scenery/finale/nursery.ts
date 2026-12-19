import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint, midwayLink } from '../midway/mechanism';
import type { MidwaySheet } from '../midway/pages';
import type { MidwayWreck } from '../midway/wreck';

const HATCH = [
  ['apricot', 'blockage'],
  ['pistachio', 'bomb'],
  ['rose', 'rose'],
  ['apricot', 'latrine'],
  ['pistachio', 'pistachio'],
  ['rose', 'parcel'],
] as const;

function feed(time: number) {
  const step = time / 0.84;
  return Math.floor(step) + ease.smoothstep((step % 1) / 0.71);
}

class Parcel {
  private readonly first: Sprite;
  private readonly second: Sprite;
  private readonly place: number;

  constructor(
    parent: Container,
    art: MidwaySheet,
    place: number,
    [hatch, odd]: (typeof HATCH)[number],
  ) {
    this.place = place;
    this.first = midwayJoint(parent, art, hatch, 0, 0, 21, 21);
    this.second = midwayJoint(parent, art, odd);
    this.second.anchor.set(0.5);
  }

  frame(steps: number, breakAt: number) {
    const distance = this.place + steps;
    const u = (distance % HATCH.length) / HATCH.length;
    const born =
      Math.floor(distance / HATCH.length) * HATCH.length - this.place;
    const changed = breakAt >= 0 && born > breakAt;
    const active = changed ? this.second : this.first;
    this.first.visible = !changed && u < 0.835;
    this.second.visible = changed && u < 0.835;
    if (u >= 0.835) return;
    const x = 1046 - 257 * u;
    const dx = x - 859;
    const rim = 649 - 0.38 * dx - 0.00054 * dx * dx;
    const sink = ease.smoothstep((u - 0.698) / 0.137);
    active.position.set(x, rim - 9 + sink * 12);
    active.scale.set(1 - sink);
    active.rotation = -u * (changed ? 6.28 : 12.4);
  }
}

/** The maternity line dispenses one rolling delivery per tooth. Kicks can advance both ratchets. */
export class LabourWard {
  readonly view = new Container({ label: 'The Birth Canal' });
  private readonly litter: Parcel[] = [];
  private readonly parent = new Container({ label: 'delivery room' });
  private readonly eyes: Sprite;
  private readonly mouth: Sprite;
  private readonly left: Sprite;
  private readonly right: Sprite;
  private readonly key: Sprite;
  private readonly axle: Sprite;

  constructor(art: MidwaySheet) {
    for (const [i, pair] of HATCH.entries())
      this.litter.push(new Parcel(this.view, art, i, pair));
    this.view.addChild(this.parent);
    this.key = midwayJoint(this.parent, art, 'key', 16, -72, 28, 31);
    midwayJoint(this.parent, art, 'deliverer', 0, 0, 72, 87);
    this.eyes = midwayJoint(this.parent, art, 'worry', -13, -17, 30, 30);
    this.mouth = midwayJoint(this.parent, art, 'push', -20, 27, 23, 23);
    this.axle = midwayJoint(this.view, art, 'axle', 1108, 511, 28, 28);
    this.left = midwayJoint(this.view, art, 'glove', 913, 528, 14, 28);
    this.right = midwayJoint(this.view, art, 'glove', 1108, 511, 14, 28);
    this.right.scale.y = -1;
    this.right.label = 'crank hand';
    midwayJoint(this.view, art, 'rail', 788, 514);
  }

  /** A lot keeps its contents until it exits under the lip. The next pass can replace it. @hot */
  frame(time: number, _tier: Tier, w: MidwayWreck | null) {
    const extra = w ? w.left.travel + w.right.travel : 0;
    const steps = feed(time) + extra * 0.67;
    const breakAt = w ? feed(Math.max(0, time - w.elapsed)) : -1;
    for (const parcel of this.litter) parcel.frame(steps, breakAt);
    const t = time % 0.84;
    const breathe = midwayArc(t, 0.64);
    const tilt = w?.swing ?? 0;
    const effort = breathe + (w?.lift ?? 0) * 0.61;
    this.parent.position.set(1022 + 5 * tilt, 524 - 8 * effort);
    this.parent.rotation = 0.06 * breathe + 0.12 * tilt;
    this.axle.rotation = -steps * 1.03;
    this.key.rotation = -1.42 + steps * 0.89;
    this.eyes.y = -17 + 3 * effort;
    this.eyes.scale.y = 1 - 0.71 * midwayArc(t - 0.51, 0.23);
    this.mouth.scale.set(0.58 + 0.35 * effort, 0.33 + 0.56 * effort);
    const gripX = this.axle.x + 14 * Math.cos(this.axle.rotation);
    const gripY = this.axle.y + 14 * Math.sin(this.axle.rotation);
    midwayLink(this.left, 913, 528, this.parent.x - 53, this.parent.y + 7);
    midwayLink(this.right, gripX, gripY, this.parent.x + 51, this.parent.y);
    this.left.scale.x *= 1.43;
    this.right.scale.x *= 1.43;
  }
}
