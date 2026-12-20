import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import {
  EndAct,
  type FinaleFrame,
  FinaleScatter,
  stageHinge,
} from '../end/stage';
import { pipeCel, plumbingBeat } from './plumbing';

const CHIN = [
  [0, 146],
  [47, 138],
  [67, 151],
  [80, 181],
  [94, 195],
  [112, 193],
  [133, 203],
  [149, 208],
  [165, 205],
  [177, 198],
  [194, 199],
  [205, 197],
  [221, 199],
  [248, 201],
  [280, 202],
  [288, 202],
] as const;
const TANK = [
  [0, 151],
  [43, 150],
  [64, 164],
  [67, 130],
  [77, 119],
  [127, 112],
  [142, 61],
  [149, 31],
  [150, 0],
  [288, 0],
] as const;

function throat() {
  const mouth = new Graphics({ label: 'trapdoor tongue' });
  mouth.context.batchMode = 'batch';
  mouth
    .moveTo(-9, -2)
    .bezierCurveTo(42, -47, 95, -52, 155, -18)
    .bezierCurveTo(124, -4, 134, 44, 194, 54)
    .bezierCurveTo(141, 105, 38, 89, -9, -2)
    .fill(0x442032)
    .stroke({ color: 0x291630, width: 5, join: 'round' });
  mouth.ellipse(78, -2, 43, 28).fill(0x2b1228);
  mouth
    .moveTo(22, -4)
    .bezierCurveTo(55, -29, 98, -36, 130, -21)
    .stroke({ width: 8, color: 0x872843, cap: 'round' });
  mouth
    .moveTo(53, 9)
    .bezierCurveTo(73, 2, 120, 55, 162, 38)
    .stroke({ width: 12, color: 0x6b1e40, cap: 'round' });
  mouth
    .moveTo(8, 7)
    .bezierCurveTo(60, 7, 72, 39, 129, 34)
    .bezierCurveTo(142, 47, 124, 63, 101, 67)
    .bezierCurveTo(42, 74, 21, 36, 8, 7)
    .fill(0xcd3853);
  mouth
    .moveTo(38, 27)
    .bezierCurveTo(62, 48, 95, 51, 117, 44)
    .stroke({ width: 8, color: 0xff9398, cap: 'round' });
  return mouth;
}

/** The painted tank stays upright. Two rows of teeth swing independently about the brass pin. */
export class BogStandard extends EndAct {
  private readonly trap;
  private readonly chin;
  private readonly lid;
  private readonly gums;
  private readonly crumbs;
  private readonly paper;

  constructor(art: FuryArt) {
    super();
    this.trap = this.rear.addChild(
      new Container({ label: 'porcelain crocodile' }),
    );
    const base = art.stuntProp('LRLLX', 2);
    this.trap
      .addChild(stageHinge(base, 'tank and lever', TANK, 'upper'))
      .position.set(78, -18);
    this.gums = this.trap.addChild(throat());
    this.chin = this.trap.addChild(
      stageHinge(base, 'lower teeth', CHIN, 'lower'),
    );
    this.chin.pivot.set(-78, 18);
    this.lid = pipeCel(art, this.trap, 3, 238, 'crocodile lid');
    this.lid.anchor.set(17 / 288, 167 / 288);
    this.crumbs = new FinaleScatter(art, this.front, [
      'spark',
      'tooth',
      'bone',
      'spark',
      'tooth',
      'eye',
      'spark',
    ]);
    this.paper = pipeCel(art, this.front, 11, 138, 'last sheet');
  }

  /** A double hop puts the jaws farther down the same lane with each clang. @hot */
  pose(f: FinaleFrame) {
    const at = plumbingBeat(f);
    const t = f.age - at;
    const slide = ease.smoothstep(
      (f.age - f.first - 0.193) / (f.second - f.first - 0.35),
    );
    const pounce = ease.smoothstep(
      (f.age - f.second - 0.114) / (f.last - f.second - 0.242),
    );
    const jump = 4 * (slide * (1 - slide) + pounce * (1 - pounce));
    const shut = ventImpulse(t, -0.128, 0.032, 0.226);
    const enter = ease.outCubic(f.age / 0.241);
    const walk = ease.inQuad((f.age - f.last - 0.227) / 0.439);
    const x = f.w * (-0.186 + 0.143 * slide + 0.146 * pounce - 0.335 * walk);
    const y = f.h * (0.509 + 0.067 * shut - 0.089 * jump);
    this.trap.position.set(x - 156 * (1 - enter), y);
    this.trap.alpha = enter;
    this.trap.scale.set(0.948 - 0.237 * walk);
    this.trap.rotation = -0.073 + 0.129 * shut + 0.099 * jump - 4.6 * walk;
    this.lid.rotation = -0.454 + 0.641 * shut - 0.114 * jump;
    this.chin.rotation = 0.091 - 0.148 * shut;
    this.gums.scale.y = 1 - 0.551 * shut;
    this.crumbs.fly(t, x + 133, 0.584 * f.h, 139);
    const toss = ease.outQuad((f.age - f.last - 0.083) / 0.512);
    this.paper.visible = toss > 0;
    this.paper.position.set(
      0.283 * f.w - 0.509 * f.w * toss,
      0.578 * f.h - 0.33 * f.h * 4 * toss * (1 - toss),
    );
    this.paper.rotation = -7 * toss;
    this.paper.scale.set(0.478 * ease.outBack(toss * 3));
  }

  /** A bite feeds the portrait between the tooth rows. The hinge pulls it back into the bowl. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    const snap = ease.outQuad(u / 0.389);
    const chew = ease.smoothstep((u - 0.17) / 0.419);
    guest.position.set(
      x + (this.trap.x + 132 + 23 * (place % 2) - x) * snap - 79 * chew,
      y + (this.trap.y + 29 - y) * snap - 31 * Math.sin(Math.PI * snap),
    );
    guest.rotation = (at === f.first ? -1 : 1) * 3.13 * u;
    guest.alpha *= 1 - ease.smoothstep((u - 0.199) / 0.35);
  }
}
