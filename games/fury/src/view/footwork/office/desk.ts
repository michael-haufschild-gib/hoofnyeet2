import { Graphics, type Sprite } from 'pixi.js';
import type { FuryArt } from '../../art';
import { ScoredSet, stuntPicture } from '../scored';

const INK = 0x2d1329;

function boom() {
  return new Graphics({ label: 'arm' })
    .roundRect(-7, -17, 115, 34, 11)
    .fill(INK)
    .roundRect(-3, -11, 113, 22, 8)
    .fill(0x547391)
    .roundRect(1, -9, 105, 9, 4)
    .fill(0xd4efef)
    .roundRect(0, -16, 51, 32, 6)
    .fill(INK)
    .roundRect(4, -11, 42, 21, 3)
    .fill(0xffb913)
    .poly([8, -11, 19, -11, 11, 9, 4, 9, 4, 1])
    .fill(INK)
    .poly([30, -11, 42, -11, 31, 9, 20, 9])
    .fill(INK)
    .circle(0, 0, 15)
    .fill(INK)
    .circle(0, 0, 10)
    .fill(0x94b1bc)
    .circle(-4, -4, 4)
    .fill(0xf0ffff);
}

function ledger() {
  const strip = new Graphics()
    .moveTo(-113, -31)
    .bezierCurveTo(-43, -17, 40, -19, 110, -28)
    .lineTo(116, 14)
    .bezierCurveTo(33, 31, -33, 33, -116, 11)
    .closePath()
    .fill(0xfff3cf)
    .stroke({ color: INK, width: 5, join: 'round' })
    .moveTo(-112, 5)
    .bezierCurveTo(-24, 20, 43, 19, 112, 6)
    .stroke({ width: 7, color: 0xe1b085 });
  for (let i = 0; i < 7; i++) {
    const x = -88 + i * 26;
    strip
      .roundRect(x, -14, 13 + (i % 3) * 4, 3, 1)
      .roundRect(x, -6, 20, 3, 1)
      .fill(0xa06d51);
  }
  return strip
    .circle(86, -4, 13)
    .fill(0xb82d30)
    .circle(86, -4, 10)
    .fill(0xe6352d)
    .circle(86, -4, 7)
    .stroke({ width: 2, color: 0xffeaa0 });
}

function panel() {
  return new Graphics()
    .roundRect(-52, -51, 104, 102, 8)
    .stroke({ color: INK, width: 8 })
    .roundRect(-52, -51, 104, 102, 8)
    .stroke({ color: 0xfff7d7, width: 4 });
}

function pass() {
  return new Graphics()
    .roundRect(-17, -17, 34, 34, 8)
    .fill(INK)
    .roundRect(-14, -14, 28, 28, 5)
    .fill(0x089379)
    .poly([-9, -2, -3, 6, 9, -8], false)
    .stroke({ width: 6, color: 0xf4ffe5, join: 'round', cap: 'round' });
}

function cable() {
  return new Graphics()
    .moveTo(0, 0)
    .bezierCurveTo(-40, 28, 44, 73, 0, 100)
    .stroke({ width: 13, color: INK })
    .moveTo(0, 0)
    .bezierCurveTo(-40, 28, 44, 73, 0, 100)
    .stroke({ width: 7, color: 0x36adef })
    .roundRect(-12, 90, 24, 17, 4)
    .fill(INK)
    .roundRect(-8, 94, 16, 9, 3)
    .fill(0xffb22b);
}

function strike() {
  return new Graphics()
    .poly([0, 0, 18, 33, 30, 29, -3, 100, -1, 58, -20, 64])
    .fill(0xffbf14)
    .stroke({ color: INK, width: 4, join: 'round' })
    .poly([3, 17, 10, 47, 4, 45, 0, 74, -3, 55, -12, 58])
    .fill(0xfff3a6);
}

/** A small stock of props in depth order. Duplicate marks reuse geometry, including the nine squares. */
export class Office extends ScoredSet {
  readonly worker;
  readonly arm;
  readonly slips;
  readonly blade;
  readonly roll;
  readonly bands;
  readonly feed;
  readonly eye;
  readonly rack;
  readonly cloud;
  readonly leads;
  readonly bolts;
  readonly mum;
  readonly sandal;
  readonly cow;
  readonly panels;
  readonly hand;
  readonly checks;
  readonly correct;
  readonly crowd;
  readonly scraps;
  /** The strip above the kicks, even on a short landscape stage. */
  get sky() {
    return Math.min(this.floor - 250, this.floor * 0.32 - 111);
  }
  constructor(art: FuryArt) {
    super(art, 'LLXLL', 'tomorrow got fired');
    const layer = this.stage;
    this.worker = this.prop(0, 'robot');
    this.slips = Array.from({ length: 5 }, (_, i) =>
      this.prop(1, 'pink ' + (i + 1)),
    );
    this.mum = this.prop(7, 'mum');
    this.leads = this.copies(cable(), 'wire', 3);
    this.rack = this.prop(5, 'rack');
    this.bolts = this.copies(strike(), 'bolt', 3);
    this.cloud = this.prop(6, 'cloud');
    this.cow = this.prop(9, 'cow');
    this.sandal = this.prop(8, 'sandal');
    this.crowd = [
      this.guest(),
      this.guest(),
      this.guest(),
      this.guest(),
      this.guest(),
      this.guest(),
    ] as const;
    this.arm = layer.addChild(boom());
    this.blade = this.prop(2, 'blade');
    const strip = ledger();
    this.bands = this.copies(strip, 'band', 7);
    this.feed = layer.addChild(
      new Graphics({ context: strip.context, label: 'tape' }),
    );
    this.roll = this.prop(3, 'receipt');
    this.eye = this.prop(4, 'eye');
    this.panels = this.copies(panel(), 'tile', 9);
    this.checks = this.copies(pass(), 'check', 9);
    this.hand = this.prop(10, 'cursor');
    this.correct = this.prop(11, 'correct');
    this.scraps = this.copies(
      new Graphics()
        .poly([-9, -17, 9, -12, 7, 13, -7, 17])
        .fill(0xffffff)
        .stroke({ color: INK, width: 3 }),
      'offcut',
      9,
    );
  }
}

/** Land an illustrated joint rather than the centre of its atlas cell. */
export function pinOfficeProp(
  part: Sprite,
  x: number,
  y: number,
  px: number,
  py: number,
  size: number,
  angle: number,
  across = 1,
) {
  const dx = (px * across * size) / 288,
    dy = (py * size) / 288;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  stuntPicture(
    part,
    x - dx * cos + dy * sin,
    y - dx * sin - dy * cos,
    size,
    angle,
    across,
  );
}

/** Scraps shoot out from the teeth of the saw or a shattered rack. */
export function officeScraps(
  set: Office,
  age: number,
  seat: number,
  tint: number,
) {
  const hit = set.crowd[seat];
  for (let i = 0; i < set.scraps.length; i++) {
    const flake = set.scraps[i];
    if (!flake) continue;
    const u = (age - (i % 3) * 1.2) / 68;
    flake.visible = !!hit?.struck && u >= 0 && u < 1;
    if (!hit || !flake.visible) continue;
    const sign = i % 2 === 0 ? 1 : -1;
    const travel = -14 + (i % 5) * 51;
    flake.position.set(
      hit.x + Math.sign(hit.x) * travel * u,
      hit.y + u * (422 * u - 338 - ((i * 113) % 318)),
    );
    flake.rotation = i + sign * u * 9;
    flake.tint = tint;
    const scale = (1.25 - u) * (0.51 + (i % 4) * 0.19);
    flake.scale.set(scale * Math.cos(i + u * 8), scale);
  }
}
