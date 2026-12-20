import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf, stuntProp } from '../../gear/acts';
import { ventImpulse } from '../../scenery/vents/marks';
import { EndAct, type FinaleFrame, FinaleScatter } from '../end/stage';
import { dinnerCel } from './service';

const GEAR = 0.391;
const PALM_X = -82 * GEAR;
const PALM_Y = -92 * GEAR;
const COOK = 0.684;

function iron() {
  const rail = new Graphics({ label: 'turning spit' });
  rail.context.batchMode = 'batch';
  rail
    .moveTo(-220, 0)
    .lineTo(220, 0)
    .stroke({ color: 0x461e26, width: 12, cap: 'round' });
  rail
    .moveTo(-220, -1)
    .lineTo(220, -1)
    .stroke({ color: 0xad8b83, width: 7, cap: 'round' });
  rail
    .moveTo(-218, -3)
    .lineTo(218, -3)
    .stroke({ color: 0xffebc6, width: 2, cap: 'round' });
  return rail;
}

class VindictiveRoast {
  readonly view = new Container({ label: 'the wrong dinner' });
  private readonly expression;
  private readonly wing;
  constructor(art: FuryArt, layer: Container) {
    layer.addChild(this.view);
    dinnerCel(art, this.view, 7, 196, 'roast chicken');
    this.expression = this.view.addChild(
      new Container({ label: 'roast eyes' }),
    );
    for (const sign of [-1, 1]) {
      const eyeball = this.expression.addChild(
        pictureOf(art.common('sprites/eye'), 38),
      );
      eyeball.position.set(sign * 16, -11);
      eyeball.rotation = sign * 0.275;
    }
    const grin = stuntProp(
      art,
      'rotisserie',
      this.expression,
      6,
      65,
      'vengeful grin',
    );
    grin.position.set(-1, 15);
    this.wing = stuntProp(art, 'rotisserie', layer, 10, 98, 'crank wing');
    this.wing.anchor.set(0.085, 0.858);
  }

  /** The chicken grows a face and uses a single wing to take the handle off the chef. @hot */
  wake(f: FinaleFrame, angle: number, change: number, x: number, y: number) {
    const breathe = ease.outBack((f.age - f.second) / 0.247);
    const spin = Math.sin(angle - 2.307) * (1 - change);
    this.view.position.set(-0.219 * f.w, 0.513 * f.h + 14 * spin);
    this.view.rotation = 0.173 * spin + 0.094 * change * Math.sin(13 * f.age);
    this.view.scale.y = 1 - 0.375 * spin * spin;
    this.expression.visible = breathe > 0;
    this.expression.position.set(3, -9);
    this.expression.scale.set(breathe);
    this.wing.visible = change > 0;
    const shoulderX = this.view.x + 17;
    const shoulderY = this.view.y + 14;
    const dx = x - shoulderX;
    const dy = y - shoulderY;
    this.wing.position.set(shoulderX, shoulderY);
    this.wing.rotation = Math.atan2(dy, dx) + 0.751;
    this.wing.scale.set((Math.hypot(dx, dy) * change) / 157);
  }
}

/** The chicken steals the handle between the second and third turns, switching dinner and cook. */
export class RotisserieClub extends EndAct {
  private readonly axle;
  private readonly chef;
  private readonly fire;
  private readonly bird;
  private readonly wheel;
  private readonly spark;
  private readonly supper;

  constructor(art: FuryArt) {
    super();
    this.fire = stuntProp(art, 'rotisserie', this.rear, 3, 141, 'roving coals');
    this.fire.anchor.set(0.5, 0.96);
    this.axle = this.rear.addChild(iron());
    this.chef = dinnerCel(art, this.rear, 6, 288 * COOK, 'pig chef');
    this.chef.anchor.set(46 / 288, 132 / 288);
    this.wheel = dinnerCel(art, this.rear, 8, 288 * GEAR, 'spit crank');
    this.wheel.anchor.set(132 / 288, 140 / 288);
    this.bird = new VindictiveRoast(art, this.rear);
    this.spark = new FinaleScatter(art, this.front, [
      'spark',
      'spark',
      'bone',
      'tooth',
      'spark',
    ]);
    this.supper = new FinaleScatter(art, this.front, [
      'bone',
      'spark',
      'eye',
      'spark',
      'tooth',
      'bone',
      'spark',
      'tooth',
    ]);
  }

  /** Hand, lever and axle share the same crank pin throughout the takeover. @hot */
  private crank(f: FinaleFrame, change: number) {
    const t = f.age - f.last;
    const angle =
      2.307 +
      Math.PI *
        2 *
        (ease.smoothstep(f.age / f.first) +
          ease.smoothstep((f.age - f.first) / (f.second - f.first)) -
          ease.smoothstep((f.age - f.second) / (f.third - f.second)) -
          ease.smoothstep((f.age - f.third) / (f.last - f.third)) -
          0.34 * ease.outQuad(t / 0.345));
    const axleY = 0.513 * f.h;
    this.axle.position.set(0, axleY);
    this.axle.scale.x = (0.411 * f.w) / 220;
    this.wheel.position.set(0, axleY);
    this.wheel.rotation = angle;
    const x = PALM_X * Math.cos(angle) - PALM_Y * Math.sin(angle);
    const y = axleY + PALM_X * Math.sin(angle) + PALM_Y * Math.cos(angle);
    this.bird.wake(f, angle, change, x, y);
    this.turnChef(f, x, y, change);
  }

  /** A half turn suspends the chef by the apron. A whole turn after that sends him flying. @hot */
  private turnChef(f: FinaleFrame, x: number, y: number, change: number) {
    const wind = ease.inOutCubic(
      (f.age - f.second - 0.065) / (f.third - f.second - 0.065),
    );
    const spin = ease.smoothstep((f.age - f.third) / (f.last - f.third));
    const toss = ease.outQuad((f.age - f.last) / 0.574);
    const a =
      0.154 * Math.sin(f.age * 12) * (1 - change) -
      Math.PI * (wind + 2 * spin + 0.72 * toss);
    const cx = f.w * (0.225 - 0.151 * toss);
    const cy = 0.513 * f.h - 0.221 * f.h * Math.sin(Math.PI * toss);
    const px = cx - COOK * (98 * Math.cos(a) - 12 * Math.sin(a));
    const py = cy - COOK * (98 * Math.sin(a) + 12 * Math.cos(a));
    this.chef.position.set(x + (px - x) * change, y + (py - y) * change);
    this.chef.rotation = a;
  }

  /** @hot */
  pose(f: FinaleFrame) {
    const change = ease.smoothstep((f.age - f.second) / 0.311);
    const t = f.age - f.last;
    const enter = ease.outCubic(f.age / 0.197);
    const leave = ease.inQuad((t - 0.375) / 0.345);
    this.rear.alpha = enter * (1 - leave);
    this.rear.y = 69 * (1 - enter) + 74 * leave;
    this.crank(f, change);
    const at =
      f.age < f.second - 0.15
        ? f.first
        : f.age < f.third - 0.15
          ? f.second
          : f.age < f.last - 0.15
            ? f.third
            : f.last;
    const snap = ventImpulse(f.age, at - 0.135, at, at + 0.211);
    this.fire.position.set((change - 0.5) * 0.442 * f.w, 0.696 * f.h);
    this.fire.rotation = 0.09 * Math.sin(9 * f.age);
    this.fire.height = 114 + 33 * snap;
    this.spark.fly(
      f.age - at,
      (at < f.third ? -1 : 1) * 0.214 * f.w,
      0.538 * f.h,
      111,
    );
    this.supper.fly(t, 0.22 * f.w, 0.42 * f.h, 189, 1.3);
  }

  /** The portraits stick briefly to their own end of the turning spit before peeling away. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    const side = at < f.third ? -1 : 1;
    const grab = ease.outQuad(u / 0.267);
    const toss = ease.outCubic((u - 0.51) / 0.49);
    const spin = side * (u * 8 + place * 0.87);
    const pegX = side * 0.218 * f.w + Math.cos(spin) * 67;
    const pegY = 0.51 * f.h + Math.sin(spin) * 65;
    guest.position.set(
      x + (pegX - x) * grab - side * 0.13 * f.w * toss,
      y + (pegY - y) * grab - 109 * toss,
    );
    guest.rotation = side * u * 9.1;
  }
}
