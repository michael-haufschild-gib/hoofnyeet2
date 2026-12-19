import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint, midwayLink } from '../midway/mechanism';
import type { MidwaySheet } from '../midway/pages';
import type { MidwayWreck } from '../midway/wreck';

class BroodyGoose {
  private readonly perch = new Container({ label: 'Brenda' });
  private readonly head: Sprite;
  private readonly key: Sprite;
  private readonly wing: Sprite;
  private readonly near: Sprite;
  private readonly toe: Sprite;
  private readonly fluff: Sprite[] = [];

  constructor(parent: Container, art: MidwaySheet) {
    parent.addChild(this.perch);
    this.key = midwayJoint(this.perch, art, 'windup', 16, -24, 4, 32);
    this.wing = midwayJoint(this.perch, art, 'fan', -14, 2, 81, 79);
    this.toe = midwayJoint(this.perch, art, 'tail', -27, 27, 9, 9);
    this.toe.scale.x = -1;
    midwayJoint(this.perch, art, 'brood', 0, 0, 61, 61);
    this.near = midwayJoint(this.perch, art, 'fan', 22, 1, 81, 79);
    this.near.scale.x = -1;
    this.head = midwayJoint(this.perch, art, 'goose', -36, -31, 48, 48);
    this.perch.scale.set(1.43);
    midwayJoint(parent, art, 'basket', 707, 464);
    for (let i = 0; i < 5; i++)
      this.fluff.push(midwayJoint(parent, art, 'fluff', 0, 0, 16, 16));
  }

  frame(
    time: number,
    tier: Tier,
    call: number,
    turn: number,
    w: MidwayWreck | null,
  ) {
    const push = w?.lift ?? 0;
    const sway = w?.swing ?? 0;
    const lift = 42 * call + 13 * push + 17 * (w?.entered ?? 0);
    const slap = Math.sin(14.9 * time);
    this.perch.position.set(939 + 18 * sway, 486 - lift);
    this.perch.rotation = 0.074 * Math.sin(3 * time) + 0.13 * sway;
    this.head.rotation = -0.11 - 0.26 * call + 0.08 * slap;
    this.head.y = -31 - 12 * call - 11 * push;
    this.key.rotation = -1.33 + 0.74 * Math.sin(turn * 0.5);
    this.wing.rotation = -0.66 + (0.21 + call * 0.87) * slap;
    this.near.rotation = 0.75 - (0.16 + call * 0.91) * slap;
    this.toe.rotation = call - 0.57 * slap;
    let i = 0;
    for (const piece of this.fluff) {
      const u = (0.71 * time + 0.21 * i) % 1;
      const arc = midwayArc(u, 1);
      const side = i % 2 === 0 ? 1 : -1;
      piece.visible = tier < 2 && lift > 3;
      piece.position.set(928 + side * (91 + 138 * u), 432 + 98 * u - 127 * arc);
      piece.scale.set(arc * ease.linear(lift / 39));
      piece.rotation = side * (3 * arc + 0.29);
      i++;
    }
  }
}

/** Brass doors reveal a cuckoo with a seriously overprotective mother. */
export class CuckooBrood {
  readonly view = new Container({ label: 'The Crack of Dawn' });
  private readonly mother: BroodyGoose;
  private readonly west: Sprite;
  private readonly east: Sprite;
  private readonly hour: Sprite;
  private readonly minute: Sprite;
  private readonly face: Sprite;
  private readonly spring: Sprite;
  private readonly son: Sprite;
  private readonly bell: Sprite;

  constructor(art: MidwaySheet) {
    this.mother = new BroodyGoose(this.view, art);
    midwayJoint(this.view, art, 'belfry', 824, 620);
    this.hour = midwayJoint(this.view, art, 'cog', 882, 705, 33, 33);
    this.minute = midwayJoint(this.view, art, 'cog', 989, 705, 33, 33);
    this.face = midwayJoint(this.view, art, 'alarm', 934, 708, 39, 39);
    this.spring = midwayJoint(this.view, art, 'coil', 0, 0, 0, 33);
    this.spring.scale.y = 0.59;
    this.son = midwayJoint(this.view, art, 'hatchling', 0, 0, 33, 33);
    this.west = midwayJoint(this.view, art, 'west hatch', 832, 707, 8, 87);
    this.east = midwayJoint(this.view, art, 'east hatch', 1036, 707, 102, 87);
    this.bell = midwayJoint(this.view, art, 'alarm bell', 933, 603, 29, 50);
  }

  private doors(open: number) {
    const edge = 1 - 0.83 * open;
    this.west.scale.x = this.east.scale.x = edge;
    this.west.skew.y = 0.18 * open;
    this.east.skew.y = -0.18 * open;
  }

  private call(time: number, reach: number, w: MidwayWreck | null) {
    const lurch = w?.swing ?? 0;
    const x = 965 - 58 * reach + 13 * lurch;
    const y = 711 - 28 * reach + 7 * Math.sin(time * 8) - 7 * (w?.lift ?? 0);
    midwayLink(this.spring, x, y, 990, 722);
    this.son.position.set(x, y);
    this.son.rotation =
      -0.14 * reach + 0.15 * Math.sin(time * 11) + 0.28 * lurch;
    this.son.scale.set(0.36 + reach * 0.81);
    this.bell.rotation =
      0.42 * Math.sin(18 * time) * (reach + (w?.lift ?? 0) * 0.5);
  }

  /** The door leaves pivot at the jambs. Their cogwheels advance independently after a jam. @hot */
  frame(time: number, tier: Tier, w: MidwayWreck | null) {
    const t = time % 4.09;
    const open =
      ease.inOutQuad((t - 0.33) / 0.65) - ease.inOutQuad((t - 2.97) / 0.63);
    const call = midwayArc(t - 0.79, 1.12) + midwayArc(t - 1.91, 0.98);
    const reach =
      w?.mix(call, 0.66 + 0.16 * Math.sin(time * 6.57) + w.lift * 0.19) ?? call;
    const a = time * 1.47 + (w?.left.travel ?? 0) * 1.41;
    const b = time * 1.47 + (w?.right.travel ?? 0) * 1.41;
    this.hour.rotation = a;
    this.minute.rotation = -b;
    this.face.rotation = (b - a) * 0.52 - time * 1.13;
    this.doors(w?.mix(open, 1) ?? open);
    this.call(time, reach, w);
    this.mother.frame(time, tier, reach, a + b, w);
  }
}
