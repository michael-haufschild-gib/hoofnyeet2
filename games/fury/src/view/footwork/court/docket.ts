import { Graphics } from 'pixi.js';
import type { FuryArt } from '../../art';
import { RedWake } from '../aftermath';
import { ScoredSet } from '../scored';

function cord() {
  return new Graphics()
    .roundRect(0, -10, 100, 20, 8)
    .fill(0x3e0920)
    .roundRect(0, -7, 100, 14, 5)
    .fill(0xe12632)
    .roundRect(2, -5, 94, 3, 1)
    .fill(0xff9487)
    .moveTo(13, -7)
    .lineTo(5, 7)
    .moveTo(31, -7)
    .lineTo(23, 7)
    .moveTo(49, -7)
    .lineTo(41, 7)
    .moveTo(67, -7)
    .lineTo(59, 7)
    .moveTo(85, -7)
    .lineTo(77, 7)
    .stroke({ color: 0x740d1d, width: 4 });
}

function crack() {
  return new Graphics({ label: 'floor cracks' })
    .poly([
      -27, -7, -44, 3, -112, -8, -91, 3, -167, 11, -104, 9, -118, 24, -74, 7,
      -31, 18, -6, 7, 36, 12, 60, 5, 142, 22, 97, 7, 195, 1, 88, -3, 105, -12,
      52, 0, 12, -6,
    ])
    .fill(0x2f1128);
}

function cheese() {
  return new Graphics()
    .moveTo(1, 0)
    .bezierCurveTo(25, 10, 80, -6, 99, 0)
    .stroke({ color: 0x5f2110, width: 14, cap: 'round' })
    .moveTo(1, 0)
    .bezierCurveTo(25, 10, 80, -6, 99, 0)
    .stroke({ color: 0xffcd32, width: 9, cap: 'round' })
    .circle(43, 6, 5)
    .circle(70, 1, 4)
    .fill(0xffcd32)
    .moveTo(2, -2)
    .bezierCurveTo(25, 7, 80, -8, 97, -2)
    .stroke({ color: 0xfff8a0, width: 2.6, cap: 'round' });
}

function flagstone() {
  return new Graphics()
    .poly([-10, -4, 1, -11, 11, -6, 8, 6, -5, 10, -12, 2])
    .fill(0x3a152b)
    .poly([-7, -3, 1, -8, 8, -5, 5, 4, -3, 6, -8, 1])
    .fill(0xd78851)
    .poly([-7, -3, 1, -8, 8, -5, -2, -2])
    .fill(0xffe097);
}

/** The docket is stacked back to front so a shoe can press a borrowed guest into the floor. */
export class Docket extends ScoredSet {
  readonly warrant = this.prop(4, 'summons');
  readonly shadow = this.stage.addChild(
    new Graphics({ label: 'descending shadow' })
      .ellipse(0, 0, 127, 15)
      .fill({ color: 0x2b0b1a, alpha: 0.42 })
      .ellipse(0, 1, 80, 7)
      .fill({ color: 0x170714, alpha: 0.57 }),
  );
  readonly stones = this.copies(flagstone(), 'upturned paving', 7);
  readonly crack = this.stage.addChild(crack());
  readonly arms = [this.stage.addChild(cord()), this.stage.addChild(cord())];
  readonly strands = this.copies(cheese(), 'melted cheese', 4);
  readonly sack = this.prop(10, 'lower loaf');
  readonly book = this.prop(6, 'law book');
  readonly defendants = [
    this.guest('defendant 1'),
    this.guest('defendant 2'),
    this.guest('defendant 3'),
    this.guest('defendant 4'),
  ];
  readonly bread = this.prop(10, 'upper loaf');
  readonly moustache = this.prop(11, 'false teeth');
  readonly bench = this.prop(7, 'entire bench');
  readonly pin = this.prop(5, 'hoof tack');
  readonly knot = this.prop(9, 'jury knot');
  readonly wigs = Array.from({ length: 6 }, (_, i) =>
    this.prop(8, 'wig ' + (i + 1)),
  );
  readonly sock = this.prop(2, 'striped sock');
  readonly boot = this.prop(0, 'justice boot');
  readonly sole = this.prop(1, 'rubber sole');
  readonly organs = [this.prop(3, 'kidney 1'), this.prop(3, 'kidney 2')];
  readonly spray: RedWake;
  /** A hit can break the pavement anywhere. Only a guest crushed on that blow can colour it red. */
  splat(
    strike: number,
    age: number,
    x: number,
    y: number,
    power: number,
    slant = 0,
  ) {
    this.spray.burst(this.held(strike) ? age : -1, x, y, power, slant);
  }

  constructor(art: FuryArt) {
    super(art, 'LLRR', 'Court of Hooves');
    this.spray = new RedWake(art);
    this.stage.addChild(this.spray.view);
  }
}
