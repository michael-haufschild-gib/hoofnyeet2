import { Container, Graphics } from 'pixi.js';
import type { BossActor } from '../../../sim/content/bosses';

const INK = 0x321027;
const MILK = 0xfff1d0;
const EGG = 0xffd332;

const WAX: Partial<Record<BossActor, number>> = {
  turkey: 0xe33b26,
  boar: 0xa84330,
  frostbite: 0x34bcee,
  maitre: 0xb82747,
  ray: 0x38999e,
  granny: 0x9f49b5,
  sphincter: 0xfc537e,
};

const HOLES: readonly (readonly [number, number, number])[] = [
  [-35, -27, 8],
  [-11, -46, 4],
  [15, -42, 7],
  [43, -9, 6],
  [35, 28, 8],
  [10, 44, 5],
  [-26, 36, 7],
  [-46, 4, 4],
];

// Deep shadows on the cut face and pale lower lips make the holes turn with the rind.
function wheel(wax: number) {
  const face = new Graphics({ label: 'rolling rind' })
    .circle(0, 0, 68)
    .fill(INK)
    .circle(0, 0, 64)
    .fill(wax)
    .circle(0, 0, 57)
    .fill(INK)
    .circle(0, 0, 54)
    .fill(0xd47719)
    .circle(-1, -2, 52)
    .fill(EGG);
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7;
    const x = Math.cos(a),
      y = Math.sin(a);
    face
      .moveTo(59 * x, 59 * y)
      .lineTo(64 * x, 64 * y)
      .stroke({ color: 0x721a32, width: 3 });
  }
  for (const [x, y, r] of HOLES) {
    face
      .circle(x, y + 2, r + 1)
      .fill(MILK)
      .circle(x, y, r)
      .fill(0xb84b13)
      .circle(x, y + 2, r - 2)
      .fill(0xe98a13);
  }
  return face
    .poly([24, -58, 49, -36, 39, -28, 29, -37, 21, -31, 17, -41])
    .fill(wax)
    .circle(0, 0, 35)
    .fill(INK)
    .circle(0, 1, 31)
    .fill(0x661a28)
    .circle(0, 5, 26)
    .fill(0x9b352d);
}

function pilot() {
  return new Graphics({ label: 'cheese mouse' })
    .moveTo(-12, 6)
    .bezierCurveTo(-35, 16, -32, -6, -25, -4)
    .quadraticCurveTo(-19, -1, -26, 1)
    .stroke({ color: 0xff8f8e, width: 3 })
    .ellipse(-8, 1, 13, 10)
    .fill(INK)
    .ellipse(-8, 1, 10, 7)
    .fill(MILK)
    .circle(-9, -16, 13)
    .fill(INK)
    .circle(-9, -16, 10)
    .fill(MILK)
    .circle(-9, -16, 7)
    .fill(0xff7c91)
    .roundRect(10, -4, 7, 10, 2)
    .fill(INK)
    .rect(12, -3, 3, 7)
    .fill(0xffffff)
    .moveTo(-3, 0)
    .quadraticCurveTo(-14, -29, 6, -23)
    .lineTo(24, -6)
    .quadraticCurveTo(15, 2, -3, 0)
    .fill(MILK)
    .stroke({ color: INK, width: 3 })
    .circle(6, -15, 8)
    .fill(INK)
    .circle(6, -15, 6)
    .fill(0xffffff)
    .circle(9, -15, 3)
    .fill(INK)
    .circle(23, -7, 5)
    .fill(INK)
    .circle(23, -9, 2)
    .fill(0xff6380)
    .moveTo(-2, 1)
    .lineTo(16, 7)
    .lineTo(20, 4)
    .stroke({ color: INK, width: 7, cap: 'round' })
    .moveTo(-2, 1)
    .lineTo(16, 7)
    .lineTo(20, 4)
    .stroke({ color: MILK, width: 3, cap: 'round' });
}

function pedal() {
  return new Graphics({ label: 'mouse leg' })
    .roundRect(-4, -4, 28, 8, 4)
    .fill(INK)
    .roundRect(-2, -2, 24, 4, 2)
    .fill(MILK)
    .ellipse(20, 0, 4, 6)
    .fill(INK)
    .ellipse(20, 0, 2, 4)
    .fill(0xff8c84);
}

function wedge() {
  return new Graphics({ label: 'butter chock' })
    .poly([-21, 0, 17, -31, 24, -31, 24, 0])
    .fill(INK)
    .poly([-12, -3, 20, -27, 20, -3])
    .fill(0xf6a116)
    .poly([1, -3, 11, -19, 16, -22, 7, -3])
    .fill(INK)
    .roundRect(15, -46, 10, 28, 4)
    .fill(INK)
    .roundRect(10, -58, 20, 23, 9)
    .fill(INK)
    .roundRect(13, -55, 14, 17, 6)
    .fill(0xf43838)
    .roundRect(16, -52, 8, 11, 4)
    .fill(INK);
}

function porter(hat: number) {
  return new Graphics({ label: 'cheese porter' })
    .ellipse(0, -5, 10, 6)
    .fill(INK)
    .roundRect(-9, -22, 18, 19, 6)
    .fill(INK)
    .roundRect(-7, -20, 14, 15, 6)
    .fill(0xffb37e)
    .circle(-3, -14, 4)
    .circle(4, -14, 4)
    .fill(MILK)
    .circle(-1, -14, 2)
    .circle(5, -14, 2)
    .ellipse(2, -8, 3, 3)
    .fill(INK)
    .roundRect(-10, -27, 19, 10, 5)
    .fill(INK)
    .roundRect(-8, -25, 15, 7, 3)
    .fill(hat)
    .rect(-11, -20, 23, 3)
    .fill(INK);
}

function toast(top: boolean) {
  const bread = new Graphics({ label: top ? 'sesame crown' : 'toast' });
  if (!top)
    return bread
      .roundRect(-85, -16, 170, 17, 9)
      .fill(INK)
      .roundRect(-81, -13, 162, 10, 5)
      .fill(0xe98429)
      .roundRect(-78, -13, 155, 4, 2)
      .fill(MILK);
  bread
    .moveTo(-84, 0)
    .quadraticCurveTo(-84, -33, -32, -32)
    .lineTo(38, -32)
    .quadraticCurveTo(86, -32, 84, 0)
    .fill(0xe68123)
    .stroke({ color: INK, width: 5 })
    .moveTo(-78, -4)
    .quadraticCurveTo(-72, -33, -21, -29)
    .lineTo(32, -29)
    .quadraticCurveTo(73, -29, 74, -10)
    .quadraticCurveTo(0, -21, -78, -4)
    .fill(0xffba45)
    .roundRect(-89, -6, 177, 10, 5)
    .fill(INK)
    .roundRect(-86, -4, 171, 5, 2)
    .fill(0x9dc22b)
    .poly([-40, 0, 16, 0, 4, 15])
    .fill(EGG);
  for (let i = 0; i < 8; i++)
    bread.ellipse(-57 + 16 * i, -19 + 5 * Math.cos(i * 4), 5, 2).fill(MILK);
  return bread;
}

function scar() {
  return new Graphics({ label: 'furrow' })
    .ellipse(-2, -1, 62, 7)
    .fill({ color: INK, alpha: 0.63 })
    .poly([-54, 1, -33, -5, -21, 1, 38, -4, 53, 2, 10, 5])
    .fill(0x613127)
    .poly([-48, 1, -54, -13, -36, -6, -35, -11, -18, 1])
    .fill(0x506425)
    .poly([32, 0, 48, -18, 47, -6, 61, -11, 48, 1])
    .fill(0x526d32)
    .poly([36, -1, 46, -11, 42, -3, 47, -4])
    .fill(0xccdc4e);
}

function crumbs() {
  return new Graphics({ label: 'dug earth' })
    .poly([-4, 0, -6, -10, 3, -12, 7, -3])
    .fill(INK)
    .poly([-3, -3, -3, -9, 1, -10, 4, -4])
    .fill(0xad601f)
    .poly([0, -10, -4, -17, 2, -15, 7, -19, 4, -10])
    .fill(0x94ba27);
}

/** Built once per cheesemonger. The tread turns around a stationary pilot's cradle. */
export class CheeseProps {
  readonly stage = new Container({ label: 'cheese press', visible: false });
  readonly hub = new Container({ label: 'cheese axle' });
  readonly dirt = scar();
  readonly crumbs = [crumbs(), crumbs(), crumbs()];
  readonly rim;
  readonly chock = wedge();
  readonly crank = new Graphics({ label: 'pedals' })
    .roundRect(-13, -3, 26, 6, 3)
    .fill(INK)
    .rect(-11, -1, 22, 2)
    .fill(0xc2dcf5)
    .circle(0, 0, 4)
    .fill(INK)
    .circle(0, 0, 2)
    .fill(0xfa9a0d);
  readonly mouse = pilot();
  readonly near = pedal();
  readonly far = pedal();
  readonly workers: readonly [Graphics, Graphics] = [
    porter(0xf9d331),
    porter(0x70d2ed),
  ];
  readonly top = toast(true);
  readonly base = toast(false);
  readonly cord = new Graphics({ label: 'pull cord' })
    .rect(0, -3, 1, 6)
    .fill(INK)
    .rect(0, -1, 1, 2)
    .fill(0xffcc6e);

  constructor(actor: BossActor) {
    this.rim = wheel(WAX[actor] ?? 0xb93045);
    this.crank.position.set(1, 14);
    this.hub.addChild(this.rim, this.far, this.crank, this.mouse, this.near);
    this.stage.addChild(
      this.dirt,
      this.hub,
      this.cord,
      this.chock,
      ...this.workers,
      ...this.crumbs,
      this.base,
      this.top,
    );
  }
}
