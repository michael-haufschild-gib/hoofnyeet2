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
  [-28, -36, 11],
  [-6, -46, 6],
  [26, -36, 11],
  [42, -5, 13],
  [31, 29, 9],
  [13, 41, 5],
];

// The missing wedge faces the sky as it rolls. The next three mouthfuls
// fill the scallops until the corresponding counter knocks each one free.
function round(g: Graphics, r: number, color: number) {
  const k = r / 68;
  g.moveTo(-65 * k, -20 * k)
    .arc(0, 0, r, -2.84, 0)
    .arc(0, 0, r, 0, 1.3)
    .quadraticCurveTo(2 * k, 30 * k, -9 * k, 67 * k)
    .quadraticCurveTo(-10 * k, 28 * k, -34 * k, 59 * k)
    .quadraticCurveTo(-20 * k, 22 * k, -54 * k, 41 * k)
    .lineTo(-22 * k, -4 * k)
    .closePath()
    .fill(color);
}

function wheel() {
  const g = new Graphics({ label: 'Swiss cheese' });
  round(g, 68, INK);
  round(g, 64, 0xe77d12);
  round(g, 59, 0xffdf35);
  g.poly([-65, -20, -22, -5, -22, 10, -57, -3])
    .fill(INK)
    .poly([-61, -20, -20, -8, -20, 7, -55, -5])
    .fill(0xffae13)
    .poly([-60, -20, -19, -8, -21, -4, -58, -15])
    .fill(MILK)
    .ellipse(-41, -6, 6, 4)
    .fill(0xb54610)
    .poly([-51, 34, -21, -4, -13, 5, -39, 35])
    .fill(0xffac0d);
  for (const [x, y, r] of HOLES) {
    g.circle(x, y + 2, r + 1)
      .fill(MILK)
      .circle(x, y, r)
      .fill(0x9e3d0c)
      .ellipse(x + 1, y + 3, r - 2, r - 3)
      .fill(0xe98110);
  }
  return g.circle(0, 0, 26).fill(0x9a360e).circle(0, 4, 22).fill(0xce5d0d);
}

function bite(angle: number) {
  const part = new Graphics({ label: 'cheese bite' })
    .moveTo(66.6, -13.5)
    .quadraticCurveTo(69.4, 0, 66.6, 13.5)
    .quadraticCurveTo(13, 0, 66.6, -13.5)
    .fill(INK)
    .moveTo(62.5, -14)
    .quadraticCurveTo(65, 0, 62.5, 14)
    .quadraticCurveTo(13, 0, 62.5, -14)
    .fill(0xe77d12)
    .moveTo(57, -13)
    .quadraticCurveTo(60, 0, 57, 13)
    .quadraticCurveTo(12, 0, 57, -13)
    .fill(0xffdf35);
  part.rotation = angle;
  return part;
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

function wedge(wax: number) {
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
    .fill(wax)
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
    .poly([-53, -11, -63, -16, -54, -18, -50, -13])
    .poly([-34, -12, -41, -23, -28, -17])
    .fill(0x9f4c21)
    .poly([-53, -15, -61, -24, -50, -19])
    .poly([36, -1, 46, -11, 42, -3, 47, -4])
    .fill(0xccdc4e);
}

/** Built once per cheesemonger. The tread turns around a stationary pilot's cradle. */
export class CheeseProps {
  readonly stage = new Container({ label: 'cheese press', visible: false });
  readonly hub = new Container({ label: 'cheese axle' });
  readonly dirt = scar();
  readonly rotor = new Container({ label: 'rolling rind' });
  readonly rim = wheel();
  readonly bites = [bite(2.3), bite(1.9), bite(1.5)];
  readonly chock;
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
    this.chock = wedge(WAX[actor] ?? 0xb93045);
    this.rotor.addChild(this.rim, ...this.bites);
    this.crank.position.set(1, 14);
    const rider = new Container();
    rider.scale.set(0.81);
    rider.addChild(this.far, this.crank, this.mouse, this.near);
    this.hub.addChild(this.rotor, rider);
    this.stage.addChild(
      this.dirt,
      this.hub,
      this.cord,
      this.chock,
      ...this.workers,
      this.base,
      this.top,
    );
  }
}
