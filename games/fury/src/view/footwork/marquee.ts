import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';

const INK = 0x200d29;
const ROPE = 0xf5a739;

function paint(label: string) {
  const g = new Graphics({ label });
  g.context.batchMode = 'batch';
  return g;
}

function house() {
  const wall = paint('velour');
  wall.roundRect(-300, 0, 600, 400, 16).fill(0x150e25);
  for (let k = -10; k < 10; k++) {
    const x = k * 29;
    wall.rect(x, 8, 22, 350).fill(k % 2 === 0 ? 0x21132e : 0x25132e);
    wall.rect(x, 8, 4, 350).fill(0x2e1737);
  }
  wall.ellipse(0, 224, 260, 146).fill({ color: 0x56213d, alpha: 0.17 });
  wall.ellipse(0, 238, 197, 127).fill({ color: 0x702347, alpha: 0.13 });
  return wall;
}

function decking() {
  const floor = paint('boards');
  floor.roundRect(-300, -24, 600, 67, 11).fill(INK);
  floor.roundRect(-294, 11, 588, 25, 8).fill(0x832636);
  floor.rect(-290, 22, 580, 5).fill(0xde633b);
  floor.poly([-280, -23, 280, -23, 298, 18, -298, 18]).fill(0xa04646);
  floor.rect(-278, -23, 556, 7).fill(0x62223c);
  floor.rect(-285, -11, 570, 9).fill(0x84323f);
  floor.rect(-291, 5, 582, 12).fill(0xbb5950);
  for (let i = -8; i <= 8; i++) {
    floor
      .poly([34 * i - 1, -21, 34 * i + 1, -21, 36 * i + 2, 18, 36 * i - 1, 18])
      .fill(0x702539);
    if (i < 8)
      floor.roundRect(35 * i + 5, 9, 11 + 4 * (i % 3), 2, 1).fill(0xdf8058);
  }
  floor.roundRect(-298, 16, 596, 5, 2).fill(0xffb345);
  for (let i = -11; i <= 11; i++) {
    floor.circle(i * 25, 29, 5).fill(0x521430);
    floor.circle(i * 25, 28, 3.1).fill(0xffe681);
  }
  return floor;
}

function velvet(label: string) {
  const g = paint(label);
  g.moveTo(0, 0)
    .lineTo(166, 0)
    .quadraticCurveTo(111, 133, 45, 215)
    .quadraticCurveTo(44, 283, 84, 370)
    .quadraticCurveTo(39, 397, 0, 381)
    .closePath()
    .fill(INK);
  g.moveTo(3, 2)
    .lineTo(154, 2)
    .quadraticCurveTo(99, 140, 36, 210)
    .quadraticCurveTo(35, 285, 74, 367)
    .quadraticCurveTo(41, 390, 3, 373)
    .closePath()
    .fill(0x9e153a);
  g.moveTo(8, 3)
    .lineTo(124, 3)
    .quadraticCurveTo(72, 148, 28, 216)
    .lineTo(8, 215)
    .closePath()
    .fill(0xd62b3c);
  for (let i = 0; i < 3; i++) {
    const x = 15 + i * 42;
    g.moveTo(x, 2)
      .lineTo(x + 18, 2)
      .quadraticCurveTo(x * 0.46, 145, 13 + i * 7, 204)
      .quadraticCurveTo(x * 0.38, 112, x, 2)
      .fill(0x71133a);
    g.moveTo(x + 18, 3)
      .lineTo(x + 27, 2)
      .quadraticCurveTo(x * 0.56, 122, 13 + i * 8, 201)
      .quadraticCurveTo(x * 0.45, 124, x + 18, 3)
      .fill(0xfb5343);
    g.moveTo(7 + i * 8, 222)
      .quadraticCurveTo(12 + i * 12, 310, 24 + i * 23, 369)
      .lineTo(9 + i * 19, 372)
      .closePath()
      .fill(0x611233);
  }
  g.moveTo(7, 365)
    .quadraticCurveTo(38, 379, 72, 358)
    .stroke({ width: 6, color: ROPE });
  g.roundRect(-2, 203, 51, 21, 9).fill(INK);
  g.roundRect(1, 206, 46, 13, 7).fill(ROPE);
  g.roundRect(3, 207, 41, 4, 2).fill(0xffed8d);
  g.moveTo(40, 216)
    .quadraticCurveTo(67, 228, 66, 258)
    .stroke({ width: 5, color: ROPE });
  g.poly([65, 245, 84, 275, 59, 280]).fill(ROPE);
  g.circle(65, 249, 9).fill(0xffda63).circle(63, 246, 4).fill(0xffffb4);
  return g;
}

function pelmet() {
  const canopy = paint('gold braid');
  for (const side of [-1, 1]) {
    canopy
      .moveTo(0, 0)
      .lineTo(300 * side, 0)
      .quadraticCurveTo(154 * side, 76, 0, 0)
      .fill(INK);
    canopy
      .moveTo(2 * side, 0)
      .lineTo(296 * side, 0)
      .quadraticCurveTo(155 * side, 61, 2 * side, 0)
      .fill(0xaf1c37);
    canopy
      .moveTo(2 * side, 2)
      .quadraticCurveTo(155 * side, 63, 296 * side, 2)
      .stroke({ color: ROPE, width: 4 });
    canopy
      .moveTo(27 * side, 0)
      .quadraticCurveTo(155 * side, 34, 272 * side, 0)
      .fill(0x631633);
  }
  return canopy;
}

function lantern(side: string) {
  return paint(side + ' followspot')
    .roundRect(-16, -7, 32, 32, 7)
    .fill(INK)
    .roundRect(-12, -4, 24, 23, 5)
    .fill(0x5c4362)
    .rect(-7, -4, 7, 22)
    .fill(0x967193)
    .roundRect(-21, 14, 42, 13, 4)
    .fill(INK)
    .roundRect(-18, 17, 36, 8, 3)
    .fill(0xffad38)
    .ellipse(0, 25, 17, 4)
    .fill(0xfff7cd);
}

class Wing {
  private readonly sign;
  private readonly wing;
  private readonly beam;
  private readonly lamp;
  private readonly pool;

  constructor(view: Container, rigging: Container, sign: number) {
    const side = sign < 0 ? 'left' : 'right';
    this.sign = sign;
    const color = sign < 0 ? 0x72d9ff : 0xffbb63;
    const beam = (this.beam = view.addChild(paint(side + ' beam')));
    beam.poly([-7, 0, 7, 0, 100, 300, -100, 300]).fill({ color, alpha: 0.105 });
    beam.poly([-5, 0, 5, 0, 68, 300, -68, 300]).fill({ color, alpha: 0.072 });
    beam.poly([1, 0, 5, 0, 50, 300, 17, 300]).fill({ color, alpha: 0.042 });
    this.pool = view.addChild(
      paint(side + ' pool')
        .ellipse(0, 0, 100, 12)
        .fill({ color, alpha: 0.24 }),
    );
    this.wing = rigging.addChild(velvet(side + ' velvet'));
    this.lamp = rigging.addChild(lantern(side));
  }

  /** Shear instead of rotating the cone so it always meets the boards on the same line. @hot */
  focus(w: number, h: number, feet: number, t: number, open: number) {
    const { sign, wing, beam, lamp, pool } = this;
    const edge = Math.min(w * 0.23, h * 0.49);
    wing.position.set(sign * (0.5 * w + edge * open * 0.6), 0);
    wing.scale.set((-sign * edge) / 166, h / 400);
    const x = sign * (w * 0.306 + open * edge * 0.46);
    const y = h * (0.086 - 0.03 * open);
    const follow = w * (0.08 * Math.sin(1.07 * t + 0.61 * sign) - sign * 0.076);
    const span = Math.min(h * 0.52, w * 0.295);
    const dx = follow - x;
    const dy = feet - y;
    const angle = Math.atan2(dx, dy);
    beam.position.set(x, y);
    beam.scale.set(span / 100, Math.sqrt(dx * dx + dy * dy) / 300);
    beam.skew.x = angle;
    pool.position.set(follow, feet);
    pool.scale.set(span / 100, Math.min(span / 100, (h - feet) / 19));
    lamp.position.set(x, y);
    lamp.scale.set(Math.min(h / 322, w / 432));
    lamp.rotation = -angle;
  }
}

/** One reusable set. Lighting follows the act without filters, screen flashes or changes to the character. */
export class PracticeTheatre {
  readonly view = new Container({ label: 'hoof theatre' });
  private readonly wall = this.view.addChild(house());
  private readonly floor = this.view.addChild(decking());
  private readonly rail = new Container();
  private readonly left = new Wing(this.view, this.rail, -1);
  private readonly right = new Wing(this.view, this.rail, 1);
  private readonly fringe = this.rail.addChild(pelmet());

  constructor() {
    this.view.addChild(this.rail);
  }

  /** Keep the floor at the actual ankle height through a rotation or a replay. @hot */
  draw(w: number, h: number, feet: number, time: number, age: number) {
    const open = ease.outCubic(age / 0.37);
    this.wall.scale.set(w / 600, h / 400);
    this.floor.position.set(0, feet);
    this.floor.scale.set(w / 600, Math.min((h - feet) / 44, w / 360));
    this.fringe.scale.set(
      w / 600,
      Math.min(w / 600, h / 400) * (1 - open * 0.64),
    );
    this.left.focus(w, h, feet, time, open);
    this.right.focus(w, h, feet, time, open);
  }
}
