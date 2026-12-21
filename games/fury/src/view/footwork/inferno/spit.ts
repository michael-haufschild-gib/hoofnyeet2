import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf, stuntProp } from '../../gear/acts';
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

const GEAR = 0.391;
const PALM_X = -82 * GEAR;
const PALM_Y = -92 * GEAR;
const COOK = 0.684;
const WING_ANGLE = Math.atan2(108, 114);
const WING_REACH = Math.hypot(114, 108);
const HANDOFF = 0.151;

function iron() {
  const rail = new Graphics({ label: 'turning spit' });
  rail.context.batchMode = 'batch';
  for (const x of [-166, 166]) {
    rail.moveTo(x, 0).lineTo(x, 142).stroke({ color: 0x461e26, width: 14 });
    rail
      .moveTo(x - 1, 0)
      .lineTo(x - 1, 140)
      .stroke({ color: 0xad8b83, width: 6 });
    rail.roundRect(x - 26, 135, 52, 13, 5).fill(0x461e26);
    rail.roundRect(x - 21, 138, 38, 4, 2).fill(0xad8b83);
  }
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

function skewer(layer: Container, label: string) {
  const spike = layer.addChild(new Graphics({ label }));
  spike.context.batchMode = 'batch';
  spike
    .poly([0, -6, 98, -6, 91, -15, 140, 0, 91, 15, 98, 6, 0, 6])
    .fill(0xb2abb5)
    .stroke({ color: 0x461e26, width: 4, join: 'round' });
  spike
    .moveTo(0, -2)
    .lineTo(108, -2)
    .lineTo(121, 0)
    .stroke({ color: 0xffebc6, width: 4, cap: 'round' });
  return new DinnerReach(spike, 140);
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
    this.wing.anchor.set(12 / 144, 124 / 144);
  }

  /** The chicken grows a face and uses a single wing to take the handle off the chef. @hot */
  wake(
    f: FinaleFrame,
    axleY: number,
    angle: number,
    change: number,
    x: number,
    y: number,
  ) {
    const breathe = ease.outBack((f.age - f.second) / 0.247);
    const spin = Math.sin(angle - 2.307) * (1 - change);
    this.view.position.set(-0.219 * Math.min(f.w, 840), axleY + 14 * spin);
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
    this.wing.rotation = Math.atan2(dy, dx) + WING_ANGLE;
    this.wing.scale.set((Math.hypot(dx, dy) * change) / WING_REACH);
  }
}

/** The chicken steals the handle between the second and third turns, switching dinner and cook. */
export class RotisserieClub extends EndAct {
  private readonly axle;
  private readonly chef;
  private readonly fire;
  private readonly bird;
  private readonly wheel;
  private readonly main;
  private readonly second;
  private readonly aim = new DinnerAim();
  private readonly spark;
  private readonly supper;

  constructor(art: FuryArt) {
    super();
    this.axle = this.rear.addChild(iron());
    this.fire = stuntProp(art, 'rotisserie', this.rear, 3, 141, 'roving coals');
    this.fire.anchor.set(0.5, 139 / 144);
    this.main = skewer(this.rear, 'spit point');
    this.second = skewer(this.rear, 'spit prong');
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
  private crank(f: FinaleFrame) {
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
    const rise = Math.min(179, 0.436 * f.floor);
    const axleY = f.floor - rise;
    this.axle.position.set(0, axleY);
    this.axle.scale.set((0.411 * Math.min(f.w, 840)) / 220, rise / 148);
    this.wheel.position.set(0, axleY);
    this.wheel.rotation = angle;
    const x = PALM_X * Math.cos(angle) - PALM_Y * Math.sin(angle);
    const y = axleY + PALM_X * Math.sin(angle) + PALM_Y * Math.cos(angle);
    const steal = f.age - f.second;
    this.bird.wake(f, axleY, angle, ease.smoothstep(steal / HANDOFF), x, y);
    this.turnChef(f, x, y, ease.smoothstep((steal - HANDOFF) / 0.16));
  }

  /** A half turn suspends the chef by the apron. A whole turn after that sends him flying. @hot */
  private turnChef(f: FinaleFrame, x: number, y: number, change: number) {
    const wind = ease.inOutCubic(
      (f.age - f.second - HANDOFF) / (f.third - f.second - HANDOFF),
    );
    const spin = ease.smoothstep((f.age - f.third) / (f.last - f.third));
    const toss = ease.outQuad((f.age - f.last) / 0.574);
    const a =
      0.154 * Math.sin(f.age * 12) * (1 - change) -
      Math.PI * (wind + 2 * spin + 0.72 * toss);
    const cx = Math.min(f.w, 840) * (0.225 - 0.151 * toss);
    const cy =
      this.axle.y - Math.min(this.axle.y - 171, 146) * Math.sin(Math.PI * toss);
    const px = cx - COOK * (98 * Math.cos(a) - 12 * Math.sin(a));
    const py = cy - COOK * (98 * Math.sin(a) + 12 * Math.cos(a));
    this.chef.position.set(x + (px - x) * change, y + (py - y) * change);
    this.chef.rotation = a;
  }

  /** Two sliding points hinge off the same spit. The roast steals the handle for the right pair. @hot */
  private hook(f: FinaleFrame, at: number, reach: number) {
    const index = kitchenIndex(f, at);
    const first = f.aim(index);
    const side = at < f.third ? -1 : 1;
    const px = this.axle.scale.x * 133 * side;
    const x = first?.x ?? px + 43 * side;
    const y = first?.y ?? f.floor;
    const t = f.age - at;
    this.main.extend(px, this.axle.y, x, y, reach, -side * 32);
    this.aim.lineUp(f, index, 1, x + side * 61);
    this.second.extend(
      px,
      this.axle.y,
      this.aim.x,
      this.aim.y,
      index % 2 === 1 ? reach : 0,
      side * 35,
    );
    this.spark.fly(first?.held ? t : -1, x, y, 111);
  }

  /** @hot */
  pose(f: FinaleFrame) {
    const change = ease.smoothstep((f.age - f.second) / 0.311);
    const t = f.age - f.last;
    const enter = ease.outCubic(f.age / 0.197);
    const leave = ease.inQuad((t - 0.375) / 0.345);
    this.rear.x = (enter - 1 + leave) * (f.w / 2 + 408);
    this.crank(f);
    const at = kitchenBeat(f);
    const snap = dinnerThrust(f.age - at);
    this.hook(f, at, snap);
    this.fire.position.set(
      (change - 0.5) * 0.442 * Math.min(f.w, 840),
      f.floor,
    );
    this.fire.rotation = 0.09 * Math.sin(9 * f.age);
    this.fire.height = 114 + 33 * snap;
    this.supper.fly(f.held(3) ? t : -1, this.chef.x, this.chef.y, 189, 1.3);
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
    const point = servingRank(f, at, x, y) === 0 ? this.main : this.second;
    const orbit = ease.smoothstep((f.age - at - 0.094) / 0.1);
    const toss = ease.outCubic((u - 0.51) / 0.49);
    const spin = side * (u * 8 + place * 0.87);
    const pegX = side * 0.218 * Math.min(f.w, 840) + Math.cos(spin) * 67;
    const pegY = this.axle.y + Math.sin(spin) * 65;
    const tx = u > 0 ? point.x : x;
    const ty = u > 0 ? point.y : y;
    guest.position.set(
      tx + (pegX - tx) * orbit - side * 0.13 * f.w * toss,
      ty + (pegY - ty) * orbit - 109 * toss,
    );
    guest.rotation = side * u * 9.1;
  }
}
