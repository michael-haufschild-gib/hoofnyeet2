import { Container, Graphics, Sprite } from 'pixi.js';
import type { FuryArt } from '../art';
import { headlinerPath } from '../players/program';

const INK = 0x260e26;
const RUBY = 0xd90632;
const HONEY = 0xffad0c;
const CREAM = 0xfff2cc;

function figures(g: Graphics, y: number, fill: number, width: number) {
  g.moveTo(-210, y - 18)
    .lineTo(-173, y - 54)
    .lineTo(-138, y - 54)
    .lineTo(-138, y + 28)
    .lineTo(-116, y + 28)
    .lineTo(-116, y + 52)
    .lineTo(-201, y + 52)
    .lineTo(-201, y + 28)
    .lineTo(-177, y + 28)
    .lineTo(-177, y - 13)
    .lineTo(-196, y + 1)
    .closePath();
  for (const x of [-62, 41]) g.roundRect(x - 47, y - 55, 94, 108, 39);
  g.fill(fill).stroke({ width, color: INK, join: 'round' });
}

/** A cutter's numerals, with the same deep red edge and yellow cheek as the handbill. */
export function centenaryInk() {
  const g = new Graphics({ label: 'hundred' });
  figures(g, 5, RUBY, 10);
  figures(g, -4, HONEY, 7);
  g.poly([
    -204, -22, -172, -53, -144, -53, -144, -13, -171, -13, -171, -27, -195, -8,
  ]).fill(CREAM);
  g.moveTo(-192, 29).lineTo(-156, 29).stroke({ width: 4, color: CREAM });
  for (const x of [-62, 41]) {
    g.moveTo(x - 41, -7)
      .quadraticCurveTo(x - 45, -54, x, -54)
      .quadraticCurveTo(x + 42, -54, x + 41, -12)
      .quadraticCurveTo(x + 1, 0, x - 41, -7)
      .fill(CREAM);
    g.roundRect(x - 14, -34, 28, 58, 14).fill(INK);
    g.roundRect(x - 6, -26, 11, 42, 5).fill(RUBY);
    g.roundRect(x - 6, -16, 11, 32, 5).fill(CREAM);
    g.moveTo(x - 33, -29)
      .quadraticCurveTo(x - 30, -40, x - 19, -42)
      .stroke({ width: 5, color: 0xffffff, cap: 'round' });
  }
  g.skew.x = 0.1;
  g.x = -6;
  return g;
}

/** The closing medal leaves its imprint in the Postmaster's red wax. */
export function solarWax(art: FuryArt) {
  const wax = new Container({ label: 'sun seal' });
  const die = wax.addChild(new Graphics());
  const points: number[] = [];
  for (let i = 0; i < 28; i++) {
    const a = (Math.PI * i) / 14;
    const radius = i % 2 ? 51 : 67;
    points.push(Math.cos(a) * radius, Math.sin(a) * radius);
  }
  die.poly(points).fill(HONEY).stroke({ width: 6, color: INK, join: 'round' });
  die.circle(0, 0, 48).fill(0x870b28).stroke({ width: 4, color: INK });
  die.circle(1, -5, 40).fill(RUBY).stroke({ width: 3, color: 0xff6740 });
  const shoe = wax.addChild(new Sprite(art.seraph(0)));
  shoe.anchor.set(0.5);
  shoe.position.y = -4;
  shoe.scale.set(71 / 288);
  wax.position.x = 166;
  return wax;
}

/** The same lipstick-stained handles roll apart to expose the unwritten reverse. */
export class Indenture extends Container {
  private readonly left: Sprite;
  private readonly right: Sprite;
  private readonly folds: Sprite[] = [];

  constructor(art: FuryArt) {
    super({ label: 'parchment' });
    const page = headlinerPath('postmaster');
    for (let i = 0; i < 8; i++) {
      const paper = art.frame(page, i % 2 ? 489 : 345, 371, 22, 140);
      const leaf = this.addChild(new Sprite(paper));
      leaf.anchor.set(0.5, 0.52);
      leaf.scale.y = 1.1;
      this.folds.push(leaf);
    }
    this.left = this.addChild(new Sprite(art.frame(page, 292, 352, 56, 160)));
    this.right = this.addChild(new Sprite(art.frame(page, 509, 352, 65, 160)));
    this.left.anchor.set(0.96, 0.5);
    this.right.anchor.set(0.04, 0.5);
  }

  /** The mountain and valley folds flatten together just before the rubber lands. */
  stretch(open: number) {
    const length = 19 + 38 * open;
    let i = 0;
    for (const leaf of this.folds) {
      leaf.x = (i - 3.5) * length;
      leaf.scale.x = (length + 1.1) / 22;
      leaf.skew.y = (i % 2 ? -1 : 1) * 0.31 * (1 - open);
      i++;
    }
    this.left.x = -4 * length;
    this.right.x = 4 * length;
    this.left.rotation = 0.17 * (1 - open);
    this.right.rotation = -this.left.rotation;
  }
}
