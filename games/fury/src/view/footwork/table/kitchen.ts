import { Graphics, Sprite } from 'pixi.js';
import type { FuryArt } from '../../art';
import { ScoredSet } from '../scored';
import {
  citrusPress,
  cocktailGlass,
  cocktailParasol,
  juicingBlock,
  kitchenRail,
  meatFunnel,
} from './cutlery';

const INK = 0x32112b;

function lever() {
  return new Graphics({ label: 'grip' })
    .roundRect(-8, -10, 116, 20, 9)
    .fill(INK)
    .roundRect(-5, -6, 110, 12, 6)
    .fill(0xeb3d42)
    .roundRect(0, -4, 97, 3, 1)
    .fill(0xffb553)
    .circle(0, 0, 12)
    .fill(INK)
    .circle(0, 0, 7)
    .fill(0xffe797);
}

function straw() {
  return new Graphics({ label: 'straw' })
    .roundRect(-5, -6, 111, 12, 6)
    .fill(INK)
    .roundRect(-4, -3, 109, 6, 3)
    .fill(0xff6558)
    .rect(19, -3, 10, 6)
    .rect(57, -3, 10, 6)
    .fill(0xffffde);
}

function heart() {
  return new Graphics({ label: 'heart' })
    .moveTo(0, 43)
    .bezierCurveTo(-2, 40, -68, 1, -41, -32)
    .bezierCurveTo(-26, -49, -7, -39, 0, -28)
    .bezierCurveTo(15, -49, 52, -45, 46, -13)
    .bezierCurveTo(41, 8, 15, 33, 0, 43)
    .fill(0xf13963)
    .stroke({ width: 5, color: INK })
    .ellipse(-21, -23, 10, 6)
    .fill(0xfff5c5)
    .poly([28, -11, 12, 24, 35, -1])
    .fill(0xb8134a);
}

function thread() {
  return new Graphics()
    .roundRect(-6, 0, 12, 100, 6)
    .fill(0xb13a12)
    .roundRect(-4, 0, 8, 100, 4)
    .fill(0xffb01c)
    .roundRect(-3, 0, 3, 89, 1.5)
    .fill(0xffefa1)
    .ellipse(-1, 25, 10, 12)
    .fill(0xffca26)
    .ellipse(-3, 23, 3, 6)
    .fill(0xfffdc7);
}

function jet() {
  return new Graphics()
    .moveTo(0, 0)
    .bezierCurveTo(56, -73, 119, -82, 184, -15)
    .bezierCurveTo(123, -63, 65, -53, 0, 18)
    .fill(0xd75809)
    .moveTo(0, 0)
    .bezierCurveTo(56, -73, 119, -82, 184, -15)
    .bezierCurveTo(123, -68, 65, -58, 0, 13)
    .fill(0xffb518)
    .moveTo(12, -10)
    .bezierCurveTo(44, -43, 85, -63, 119, -51)
    .stroke({ width: 3, color: 0xfff3af })
    .ellipse(124, -73, 10, 6)
    .ellipse(17, -57, 5, 5)
    .ellipse(46, -52, 5, 8)
    .ellipse(174, -45, 6, 5)
    .ellipse(87, -86, 4, 5)
    .fill(0xffb020)
    .ellipse(121, -75, 4, 2)
    .circle(172, -46, 2)
    .fill(0xfff0a4);
}

function lid() {
  return new Graphics({ label: 'kiss' })
    .ellipse(0, 0, 30, 16)
    .fill(INK)
    .ellipse(0, -3, 24, 9)
    .fill(0x9a2855)
    .ellipse(-2, 1, 16, 7)
    .fill(0xff786d)
    .ellipse(0, -9, 17, 5)
    .fill(0xffffde);
}

function blink(name: string) {
  return new Graphics({ label: name })
    .ellipse(0, 0, 24, 30)
    .fill(INK)
    .ellipse(0, -2, 20, 24)
    .fill(0xfff4d9)
    .ellipse(6, 3, 10, 16)
    .fill(INK)
    .circle(4, -4, 4)
    .fill(0xffffff);
}

/** All depth ordering lives here. No contacts or paint paths are allocated on a punch frame. */
export class Kitchen extends ScoredSet {
  private readonly shadows = this.copies(
    new Graphics().ellipse(0, 0, 100, 10).fill({ color: INK, alpha: 0.46 }),
    'contact shadow',
    2,
  );
  readonly rails = this.copies(kitchenRail(), 'rod', 5);
  readonly intake;
  readonly mincer;
  readonly sausage;
  readonly heart;
  readonly kiss;
  readonly skillet;
  readonly shells;
  readonly sunny;
  readonly fork;
  readonly pot;
  readonly strings;
  readonly avocado;
  readonly dentist;
  readonly pit;
  readonly teeth;
  readonly duck;
  readonly orange;
  readonly press;
  readonly lever;
  readonly straw;
  readonly upper;
  readonly rams;
  readonly juice;
  readonly glass;
  readonly umbrella;
  readonly jets;
  readonly eyes;
  readonly diners;

  constructor(art: FuryArt) {
    super(art, 'LRRL', 'farm to table');
    const layer = this.stage;
    this.sausage = this.prop(1, 'sausage');
    this.mincer = this.prop(0, 'mincer');
    this.intake = layer.addChild(meatFunnel());
    this.skillet = this.prop(2, 'skillet');
    this.sunny = [
      this.prop(4, 'sunny left'),
      this.prop(4, 'sunny right'),
    ] as const;
    this.pot = this.prop(5, 'pot');
    this.fork = this.prop(6, 'fork');
    this.strings = this.copies(thread(), 'cheese thread', 4);
    this.avocado = this.prop(7, 'avocado');
    this.dentist = this.prop(9, 'dentist');
    this.press = layer.addChild(citrusPress());
    this.upper = layer.addChild(juicingBlock());
    this.duck = this.prop(10, 'duck');
    this.orange = this.prop(11, 'orange');
    this.juice = layer.addChild(
      new Graphics({ label: 'juice' })
        .poly([-44, 0, -59, -126, 59, -126, 44, 0])
        .fill(0xed5905)
        .poly([-41, -6, -57, -124, 56, -124, 39, -6])
        .fill(0xffaa13)
        .ellipse(0, -124, 57, 10)
        .fill(0xffdc41)
        .circle(-11, -46, 5)
        .circle(27, -67, 9)
        .circle(21, -23, 4)
        .fill(0xffef9a),
    );
    this.jets = this.copies(jet(), 'spray', 2);
    const left = layer.addChild(blink('left eye'));
    this.eyes = [
      left,
      layer.addChild(
        new Graphics({ label: 'right eye', context: left.context }),
      ),
    ] as const;
    this.pit = this.prop(8, 'pit');
    this.teeth = Array.from({ length: 7 }, (_, i) => {
      const tooth = layer.addChild(
        new Sprite({
          texture: art.common('carnage/tooth'),
          label: 'molar ' + (i + 1),
        }),
      );
      tooth.anchor.set(0.5);
      return tooth;
    });
    this.diners = [
      this.guest('diner 1'),
      this.guest('diner 2'),
      this.guest('diner 3'),
      this.guest('diner 4'),
    ] as const;
    this.kiss = layer.addChild(lid());
    this.heart = layer.addChild(heart());
    this.shells = Array.from({ length: 4 }, (_, i) =>
      this.prop(3, 'shell ' + (i + 1)),
    );
    this.rams = this.copies(
      new Graphics({ context: this.upper.context }),
      'ram',
      3,
    );
    this.lever = layer.addChild(lever());
    this.glass = layer.addChild(cocktailGlass());
    this.straw = layer.addChild(straw());
    this.umbrella = layer.addChild(cocktailParasol());
  }

  /** Cross the middle above Buttercup's ears, including the short side of a phone. */
  get high() {
    return this.floor - 234 - Math.min(61, this.drop * 0.34);
  }

  /** A cast shadow stays on the track while the cookware bounces. */
  shadow(at: number, x: number, radius: number) {
    const part = this.shadows[at];
    if (!part) return;
    const width = radius * Math.min(1, Math.max(0, (Math.abs(x) - 80) / 42));
    part.visible = width > 0;
    part.position.set(x, this.floor);
    part.scale.set(width / 100);
  }
}
