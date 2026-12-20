import { Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import { EndAct, type FinaleFrame, FinaleScatter } from '../end/stage';
import { dinnerCel, kitchenBeat } from './service';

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

/** The dessert jumps both clangs, disappears on the third and jumps out again after a hiccup. */
export class BuffetFromHell extends EndAct {
  private readonly lid;
  private readonly tray;
  private readonly mouth;
  private readonly drop;
  private readonly cake;
  private readonly crumbs;
  private readonly belch;

  constructor(art: FuryArt) {
    super();
    this.mouth = this.rear.addChild(gullet());
    this.drop = this.rear.addChild(drool());
    this.tray = dinnerCel(art, this.rear, 10, 242, 'hungry tray');
    this.tray.anchor.set(0.5, 101 / 288);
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
      f.w * (-0.199 + 0.403 * first - 0.403 * second) - 197 * (1 - arrive);
    const y = f.h * (0.54 + 0.035 * gulp - 0.029 * leap - 0.029 * cough);
    const spread =
      6 + f.h * (0.102 - 0.102 * gulp + 0.019 * leap + 0.021 * cough);
    const tilt = 0.073 * (first - second) * 2 - 0.067;
    this.rear.alpha = this.front.alpha = arrive;
    this.mouth.position.set(x, y);
    this.mouth.scale.set(1, (spread + 38) / 113);
    this.lid.position.set(x, Math.max(194, y - spread));
    this.tray.position.set(x, Math.min(f.h - 189, y + spread));
    this.lid.rotation = tilt - 0.095 * leap + 0.176 * cough;
    this.tray.rotation = tilt + 0.086 * leap - 0.149 * cough;
    this.drop.position.set(x + 52, this.lid.y - 3);
    this.drop.rotation = 0.064 * Math.sin(12 * f.age);
    this.drop.scale.y = spread * 0.018;
  }

  /** Two false escapes reverse the chase. The third leap starts inside the monster. @hot */
  private dessert(f: FinaleFrame) {
    const t = f.age - f.last;
    const a = ease.smoothstep((f.age - f.first + 0.152) / 0.404);
    const b = ease.smoothstep((f.age - f.second + 0.155) / 0.396);
    const bounce = 4 * (a * (1 - a) + b * (1 - b));
    const enter = ease.outCubic(f.age / 0.234);
    const swallow = ease.inCubic((t + 0.064) / 0.181);
    const exit = ease.outQuad((t - 0.281) / 0.423);
    const arc = 4 * exit * (1 - exit);
    const sway = Math.sin(23 * f.age);
    this.cake.visible = swallow < 1 || exit > 0;
    this.cake.position.set(
      f.w * (-0.198 + 0.401 * (a - b) + 0.262 * (1 - enter) + 0.377 * exit),
      f.h * (0.554 - 0.268 * bounce - 0.304 * arc) + 4 * sway - 26 * swallow,
    );
    this.cake.rotation =
      -0.22 + 0.085 * sway - 0.57 * bounce + Math.PI * 2 * (b + exit);
    this.cake.scale.set(
      (103 * (1 - swallow) + 127 * ease.outBack(3 * exit)) / 288,
    );
  }

  /** @hot */
  pose(f: FinaleFrame) {
    const t = f.age - kitchenBeat(f);
    this.jaws(f, t);
    this.dessert(f);
    this.crumbs.fly(t - 0.089, this.lid.x, 0.553 * f.h, 139);
    this.belch.fly(f.age - f.last - 0.302, this.lid.x, 0.479 * f.h, 163, 1.19);
  }

  /** Queue members wind into the open plate, then follow its moving hinge as it snaps shut. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    const side = at === f.second ? 1 : -1;
    const slide = ease.outCubic(u / 0.484);
    const hook = Math.sin(Math.PI * slide);
    guest.position.set(
      x + (this.lid.x - x + ((place % 3) - 1) * 29) * slide + side * hook * 36,
      y + ((this.tray.y + this.lid.y) * 0.5 - y) * slide - 23 * hook,
    );
    guest.rotation = side * (u * 3.9 + hook * 0.81);
    guest.alpha *= 1 - ease.smoothstep((u - 0.227) / 0.164);
  }
}
