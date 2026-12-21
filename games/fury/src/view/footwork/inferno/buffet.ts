import { type Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import { EndAct, type FinaleFrame, FinaleScatter } from '../end/stage';
import {
  DinnerAim,
  dinnerCel,
  DinnerReach,
  dinnerThrust,
  kitchenBeat,
  kitchenIndex,
  servingRank,
} from './service';

function gullet() {
  const mouth = new Graphics({ label: 'empty stomach' });
  mouth.context.batchMode = 'batch';
  mouth
    .ellipse(0, 0, 90, 113)
    .fill(0x42102e)
    .stroke({ color: 0x281327, width: 9 });
  mouth.ellipse(3, 7, 62, 88).fill(0x7a203d);
  mouth.ellipse(5, 23, 43, 64).fill(0x270e2b);
  mouth
    .moveTo(-57, -78)
    .bezierCurveTo(-95, -27, -82, 38, -51, 79)
    .stroke({ color: 0xbd4465, width: 11, cap: 'round' });
  mouth
    .moveTo(44, -72)
    .bezierCurveTo(90, -28, 79, 51, 45, 83)
    .stroke({ color: 0xb33b64, width: 8, cap: 'round' });
  mouth
    .moveTo(-60, -58)
    .bezierCurveTo(-66, -48, -70, -29, -68, -24)
    .stroke({ color: 0xff93a7, width: 7, cap: 'round' });
  return mouth;
}

function drool() {
  const drip = new Graphics({ label: 'dribble' });
  drip.context.batchMode = 'batch';
  drip
    .moveTo(-9, 0)
    .bezierCurveTo(-2, 22, -2, 66, -6, 94)
    .lineTo(6, 94)
    .bezierCurveTo(1, 64, 3, 16, 9, 0)
    .fill(0xffc8be);
  drip.ellipse(0, 92, 7, 12).fill(0xffc8be);
  drip.ellipse(2, 88, 2, 5).fill(0xfffadb);
  return drip;
}

function tongue(layer: Container, label: string) {
  const lick = layer.addChild(new Graphics({ label }));
  lick.context.batchMode = 'batch';
  lick
    .moveTo(0, -15)
    .bezierCurveTo(54, 14, 82, -27, 121, -13)
    .quadraticCurveTo(132, -11, 132, 0)
    .quadraticCurveTo(132, 17, 115, 15)
    .bezierCurveTo(74, 2, 52, 34, 0, 14)
    .fill(0xe54049)
    .stroke({ color: 0x561126, width: 4, join: 'round' });
  lick
    .moveTo(3, 9)
    .bezierCurveTo(55, 24, 78, -11, 113, 10)
    .stroke({ color: 0xb52339, width: 6, cap: 'round' });
  lick
    .moveTo(81, -8)
    .quadraticCurveTo(104, -14, 116, -7)
    .stroke({ color: 0xff9e9e, width: 5, cap: 'round' });
  return new DinnerReach(lick, 132);
}

/** The dessert jumps both clangs, disappears on the third and jumps out again after a hiccup. */
export class BuffetFromHell extends EndAct {
  private readonly lid;
  private readonly tray;
  private readonly mouth;
  private readonly drop;
  private readonly cake;
  private readonly tongues;
  private readonly aim = new DinnerAim();
  private readonly crumbs;
  private readonly belch;

  constructor(art: FuryArt) {
    super();
    this.mouth = this.rear.addChild(gullet());
    this.drop = this.rear.addChild(drool());
    this.tray = dinnerCel(art, this.rear, 10, 242, 'hungry tray');
    this.tray.anchor.set(0.5, 101 / 288);
    this.tongues = [
      tongue(this.rear, 'snatching tongue'),
      tongue(this.rear, 'second helping'),
      tongue(this.rear, 'last morsel'),
    ];
    this.lid = dinnerCel(art, this.front, 9, 246, 'hungry lid');
    this.lid.anchor.set(0.5, 193 / 288);
    this.cake = dinnerCel(art, this.front, 11, 104, 'dessert');
    this.crumbs = new FinaleScatter(art, this.front, [
      'tooth',
      'spark',
      'bone',
      'spark',
      'tooth',
    ]);
    this.belch = new FinaleScatter(art, this.front, [
      'spark',
      'tooth',
      'eye',
      'spark',
      'bone',
      'heart',
      'spark',
    ]);
  }

  /** The queue gets scooped onto the tongue before the metal teeth meet. @hot */
  private jaws(f: FinaleFrame, t: number) {
    const arrive = ease.outCubic(f.age / 0.216);
    const first = ease.smoothstep(
      (f.age - f.first - 0.212) / (f.second - f.first - 0.365),
    );
    const second = ease.smoothstep(
      (f.age - f.second - 0.212) / (f.last - f.second - 0.365),
    );
    const gulp = ventImpulse(t, -0.042, 0.129, 0.287);
    const leap = ventImpulse(t, -0.212, -0.08, 0.116);
    const cough = ventImpulse(f.age - f.last, 0.224, 0.357, 0.538);
    const x =
      Math.min(f.w, 880) * (-0.231 + 0.462 * (first - second)) -
      (0.5 * f.w + 117) * (1 - arrive);
    const hop = 4 * (first * (1 - first) + second * (1 - second));
    const size = Math.min(1, f.floor / 511);
    const tilt = 0.073 * (first - second) * 2 - 0.067;
    this.lid.rotation = tilt - 0.095 * leap + 0.176 * cough;
    this.tray.rotation = tilt + 0.086 * leap - 0.149 * cough;
    this.tray.scale.set((242 * size) / 288);
    this.lid.scale.set((246 * size) / 288);
    // The painted tongue drags on the track between bounds. Compress the bite on the crossing.
    const toe =
      125 * Math.cos(this.tray.rotation) - 69 * Math.sin(this.tray.rotation);
    const y =
      f.floor - toe * this.tray.scale.y - Math.min(157, f.floor * 0.258) * hop;
    const spread =
      size * (6 + (1 - gulp) * (63 + 12 * leap + 9 * cough - 46 * hop));
    this.tray.position.set(x, y);
    this.lid.position.set(x, y - 2 * spread);
    this.mouth.position.set(x, y - spread);
    this.mouth.scale.set(size, (spread + 38 * size) / 113);
    this.drop.position.set(x + 52 * size, this.lid.y - 3);
    this.drop.rotation = 0.064 * Math.sin(12 * f.age);
    this.drop.scale.y = spread * 0.018;
  }

  /** At the clang, each diner has its own tongue pulling it back between the closing teeth. @hot */
  private scoop(f: FinaleFrame, at: number) {
    const index = kitchenIndex(f, at);
    const t = f.age - at;
    const reach = dinnerThrust(t > 0 ? t * 1.56 : t);
    const side = index === 1 ? 1 : -1;
    for (let i = 0; i < this.tongues.length; i++) {
      const following = this.aim.lineUp(f, index, i, this.tray.x + side * 48);
      const arc = side * (i - 1) * 26;
      this.tongues[i]?.extend(
        this.tray.x + arc,
        this.tray.y - 38,
        this.aim.x,
        this.aim.y,
        i === 0 || following ? reach : 0,
        arc,
      );
    }
  }

  /** Two false escapes reverse the chase. The third leap starts inside the monster. @hot */
  private dessert(f: FinaleFrame) {
    const t = f.age - f.last;
    const a = ease.smoothstep((f.age - f.first + 0.152) / 0.404);
    const b = ease.smoothstep((f.age - f.second + 0.155) / 0.396);
    const bounce = 4 * (a * (1 - a) + b * (1 - b));
    const swallow = ease.inCubic((t + 0.064) / 0.181);
    const exit = ease.outQuad((t - 0.281) / 0.423);
    const arc = 4 * exit * (1 - exit);
    const sway = Math.sin(23 * f.age);
    this.cake.visible = swallow < 1 || exit > 0;
    const span = Math.min(f.w, 880);
    this.cake.position.set(
      span * (-0.231 + 0.462 * (a - b) + 0.377 * exit) -
        (0.5 * f.w + 117) * (1 - ease.outCubic(f.age / 0.216)),
      f.floor -
        Math.min(158, 0.31 * f.floor) -
        Math.min(0.286 * f.floor, 217) * bounce -
        Math.min(0.316 * f.floor, 226) * arc +
        4 * sway -
        26 * swallow,
    );
    this.cake.rotation =
      -0.22 + 0.085 * sway - 0.57 * bounce + Math.PI * 2 * (b + exit);
    this.cake.scale.set(
      (103 * (1 - swallow) + 127 * ease.outBack(3 * exit)) / 288,
    );
  }

  /** @hot */
  pose(f: FinaleFrame) {
    const at = kitchenBeat(f);
    const t = f.age - at;
    this.jaws(f, t);
    this.scoop(f, at);
    this.dessert(f);
    const held = f.held(kitchenIndex(f, at));
    this.crumbs.fly(held ? t - 0.089 : -1, this.lid.x, this.mouth.y, 139);
    this.belch.fly(
      f.held(2) ? f.age - f.last - 0.302 : -1,
      this.lid.x,
      this.lid.y,
      163,
      1.19,
    );
  }

  /** Queue members wind into the open plate, then follow its moving hinge as it snaps shut. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
  ) {
    const side = at === f.second ? 1 : -1;
    const tip = this.tongues[servingRank(f, at, x, y)];
    if (tip && u > 0) guest.position.set(tip.x, tip.y);
    else guest.position.set(x, y);
    guest.rotation = side * u * 6.37;
    guest.alpha *= 1 - ease.smoothstep((f.age - at - 0.081) / 0.059);
  }
}
