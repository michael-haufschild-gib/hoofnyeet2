import { Container, Graphics, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import type { TapeFrame } from '../videotape/projection';
import { circusPiece, rigLine, ringBurst } from './pieces';

function gut() {
  return new Graphics({ label: 'sausage link' })
    .roundRect(-0.19, -15, 1.38, 30, 0.3)
    .fill(0x60112f)
    .rect(-0.14, -12, 1.26, 24)
    .fill(0xe84258)
    .rect(-0.09, -9, 1.16, 5)
    .fill(0xff8a90)
    .rect(0.15, -8, 0.46, 2)
    .fill(0xffe7ba);
}

const LEFT = [
  0, 116, 47, 116, 64, 120, 78, 129, 79, 146, 73, 156, 74, 166, 79, 176, 84,
  170, 93, 165, 99, 165, 104, 169, 105, 174, 104, 180, 100, 188, 91, 196, 80,
  212, 79, 224, 81, 240, 78, 250, 70, 256, 0, 264,
];
const RIGHT = [
  189, 165, 190, 159, 194, 155, 199, 154, 204, 156, 210, 162, 215, 168, 218,
  163, 211, 127, 223, 113, 288, 108, 288, 252, 244, 258, 225, 253, 216, 249,
  212, 242, 209, 221, 210, 202, 195, 187, 190, 178,
];
const DOG = [
  83, 124, 111, 114, 139, 124, 188, 101, 190, 85, 288, 85, 288, 288, 24, 288,
  39, 151, 79, 137,
];

class Sleeve {
  private readonly line;
  private readonly from = new Point();
  private readonly to = new Point();
  private readonly seam: Point;
  private readonly cuff: Point;

  constructor(stage: Container, x: number) {
    this.seam = new Point(x, 85);
    this.cuff = x < 0 ? new Point(-4, 15) : new Point(6, 7);
    this.line = stage.addChild(new Graphics({ label: 'striped sleeve' }));
    this.line
      .rect(0, -25, 1, 50)
      .fill(0x30102d)
      .rect(0, -21, 1, 42)
      .fill(0x006b82);
    for (let i = 0; i < 6; i++)
      this.line.rect(i / 6, -21, 0.081, 42).fill(0x781251);
    this.line.rect(0, -14, 1, 6).fill({ color: 0xffd681, alpha: 0.32 });
  }

  stretch(stage: Container, chest: Container, glove: Container, u: number) {
    stage.toLocal(this.seam, chest, this.from);
    stage.toLocal(this.cuff, glove, this.to);
    rigLine(this.line, this.from.x, this.from.y, this.to.x, this.to.y, u);
  }
}

/** The clown pulls out the whole string before twisting it into a small and ungrateful dog. */
export class BloodBalloon {
  readonly view = new Container({ label: 'Blood Balloon', visible: false });
  private readonly sleeves = [
    new Sleeve(this.view, -29),
    new Sleeve(this.view, 29),
  ];
  private readonly clown;
  private readonly hands;
  private readonly links;
  private readonly clip = new Graphics({ label: 'loose end' })
    .circle(0, 0, 14)
    .fill(0x6b122b)
    .circle(0, 0, 11)
    .fill(0xf14c58)
    .circle(0, 0, 6)
    .fill(0xb20d2c)
    .rect(-3, 6, 6, 9)
    .circle(0, 16, 3)
    .fill(0xd50b30);
  private readonly coil;
  private readonly dog = new Container({ label: 'balloon dog' });
  private readonly snout;
  private readonly pop = ringBurst();

  constructor(art: FuryArt) {
    this.clown = circusPiece(
      art,
      this.view,
      2,
      'balloon clown',
      145,
      141,
      [
        30, 0, 259, 0, 258, 111, 220, 114, 195, 137, 190, 157, 190, 178, 193,
        188, 206, 196, 210, 217, 212, 245, 205, 287, 77, 287, 81, 249, 81, 223,
        84, 211, 103, 185, 104, 175, 99, 162, 91, 146, 80, 128, 70, 120, 31,
        112,
      ],
    );
    this.links = Array.from({ length: 17 }, () => this.view.addChild(gut()));
    this.view.addChild(this.clip);
    this.coil = circusPiece(art, this.view, 3, 'gut knot');
    this.view.addChild(this.dog);
    this.dog.pivot.set(-91, -39);
    circusPiece(art, this.dog, 4, 'balloon paws', 110, 146, DOG);
    this.snout = circusPiece(
      art,
      this.dog,
      4,
      'rubber muzzle',
      109,
      141,
      [
        0, 18, 184, 19, 187, 105, 152, 100, 136, 120, 128, 148, 81, 143, 75,
        131, 0, 142,
      ],
    );
    this.hands = [
      circusPiece(art, this.view, 2, 'clown glove', 56, 183, LEFT),
      circusPiece(art, this.view, 2, 'clown glove', 234, 183, RIGHT),
    ];
    this.view.addChild(this.pop);
  }

  private gloves(p: TapeFrame) {
    const { a, b, side, tick: t, u } = p;
    const arrive = 1 - ease.outCubic(t / 27);
    const bend = ease.smoothstep((t - a.tick) / 29);
    const twist =
      ease.smoothstep((t - b.tick - 4) / 22) -
      ease.smoothstep((t - b.tick - 26) / 19);
    const follow = ease.inQuad((t - 199) / 49);
    this.clown.position.set(
      p.cx + side * p.w * (0.204 + 0.54 * arrive + 0.52 * follow),
      p.ground - u * (197 + 79 * p.headroom - 46 * bend) - p.h * follow,
    );
    this.clown.scale.set(-side * 0.821 * u, 0.821 * u);
    this.clown.rotation =
      side *
      (0.13 -
        0.42 * arrive -
        0.26 * bend +
        0.28 * twist +
        Math.sin(0.139 * t) * 0.083);
    const pass =
      ease.smoothstep((t - a.tick + 19) / 19) -
      ease.smoothstep((t - a.tick - 3) / 29);
    const catchUp =
      ease.smoothstep((t - b.tick + 19) / 19) -
      ease.smoothstep((t - b.tick - 3) / 18);
    for (let i = 0; i < 2; i++) {
      const glove = this.hands[i];
      if (!glove) continue;
      const hand = i * 2 - 1;
      const wind = hand * Math.PI * twist;
      const wave = Math.sin(t * 0.154 + i);
      const grab = i === 1 ? pass : catchUp;
      const mark = i === 1 ? a : b;
      const x =
        this.clown.x - side * u * (hand * 78 * Math.cos(wind) + 32 * bend);
      const y = this.clown.y + u * (39 + 107 * Math.sin(wind) + 11 * wave);
      glove.position.set(x + (mark.x - x) * grab, y + (mark.y - y) * grab);
      glove.scale.set(-side * 0.874 * u, 0.874 * u);
      glove.rotation = side * (wind + 0.23 * wave + hand * grab * 1.2);
      this.sleeves[i]?.stretch(this.view, this.clown, glove, u);
    }
  }

  private stretch(p: TapeFrame) {
    const { u, tick: t, a, b } = p;
    const hand = this.hands[1];
    if (!hand) return;
    const pluck = ease.smoothstep((t - a.tick - 5) / 28);
    const reel =
      ease.smoothstep((t - b.tick + 19) / 19) -
      ease.smoothstep((t - b.tick - 3) / 21);
    const targetX =
      a.x + (this.coil.x - a.x) * pluck + (b.x - this.coil.x) * reel;
    const targetY =
      a.y + (this.coil.y - a.y) * pluck + (b.y - this.coil.y) * reel;
    const end = ease.linear((t - b.tick - 14) / 14);
    this.clip.visible = a.held && end < 1;
    this.clip.scale.set(u * (1 - end));
    this.clip.position.set(targetX, targetY);
    let x = hand.x,
      y = hand.y;
    for (let i = 0; i < this.links.length; i++) {
      const link = this.links[i];
      if (!link) continue;
      const k = (i + 1) / this.links.length;
      const height = 4 * k * (1 - k) * u;
      const mx = hand.x + (targetX - hand.x) * k;
      const my =
        hand.y +
        (targetY - hand.y) * k -
        height * (36 + 14 * Math.sin(6 * k + t * 0.14));
      link.visible = this.clip.visible;
      if (link.visible)
        rigLine(
          link,
          x,
          y,
          mx,
          my,
          u * (1 - end) * (0.75 + 0.14 * Math.cos(i)),
        );
      x = mx;
      y = my;
    }
  }

  private inflate(p: TapeFrame) {
    const { a, b, c, tick: t, side, u } = p;
    const from = a.held ? a : b;
    const wind = ease.outCubic((t - from.tick - 4) / 22);
    const snap = ease.smoothstep((t - b.tick + 4) / 27);
    const x = this.clown.x - side * u * 63;
    const y = this.clown.y + u * 49;
    this.coil.visible = from.held && wind > 0 && snap < 1;
    this.coil.position.set(
      from.x + (x - from.x) * wind,
      from.y + (y - from.y) * wind,
    );
    this.coil.rotation = side * (wind * 6.1 + snap * 5.87);
    this.coil.scale.set(u * wind * (0.38 + 0.29 * snap));
    const launch = ease.smoothstep((t - c.tick + 36) / 36);
    const exit = ease.outQuad((t - c.tick - 3) / 42);
    const head = 4 * launch * (1 - launch);
    const pull = ease.outQuad((t - b.tick - 16) / 18);
    const lift = side * u * 165 * pull;
    const rest = x - lift;
    this.dog.visible = pull > 0 && exit < 1;
    this.dog.position.set(
      rest + (c.x - rest) * launch - side * p.w * 0.47 * exit,
      y +
        (c.y - y) * launch -
        u * (96 * pull * (1 - launch) + 84 * head + 82 * exit),
    );
    const body = u * (0.36 + 0.28 * pull) * ease.smoothstep(pull * 3);
    this.dog.scale.set(side * body, body);
    this.dog.rotation = side * (-0.39 * (1 - launch) + 0.56 * head + 7 * exit);
    this.snout.rotation =
      Math.sin(0.185 * t) * 0.18 * (1 - launch) + head * 0.33;
    this.pop.visible = from.held && pull > 0 && pull < 1;
    this.pop.position.set(x, y);
    this.pop.scale.set(u * 1.32 * pull);
    this.pop.alpha = 1 - pull;
  }

  /** The hands cross in front of the knot to cover the last twist. */
  draw(p: TapeFrame) {
    this.gloves(p);
    p.a.carrier = this.hands[1];
    this.inflate(p);
    this.stretch(p);
  }
}
