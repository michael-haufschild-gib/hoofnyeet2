import { Container, Graphics, Sprite, type Texture } from 'pixi.js';

const INK = 0x230f23;
const DARK = 0x282436;
const LIP = 0xfff5bd;
const RUST = 0xb23422;

/** The apron slopes down at the business end so a low barrel can still be read. */
export function ploughBed() {
  const g = new Graphics({ label: 'plough' })
    .poly([
      -6, -9, 21, -38, 116, -67, 128, -85, 151, -80, 167, -22, 151, 3, -6, 3,
    ])
    .fill(DARK)
    .stroke({ color: INK, width: 6, join: 'round' })
    .poly([10, -10, 24, -32, 123, -60, 121, -18])
    .fill(0x2e4862);
  for (let x = 16; x < 117; x += 17)
    g.poly([
      x,
      -12,
      x + 14,
      -11 - x * 0.32,
      x + 22,
      -13 - x * 0.32,
      x + 9,
      -12,
    ]);
  g.fill(0x57738b);
  g.poly([-8, -11, 124, -17, 166, -9, 156, 4, -10, 4])
    .fill(0x9e493d)
    .stroke({ color: INK, width: 4, join: 'round' })
    .poly([-7, -10, 114, -15, 105, -4, -8, 0])
    .fill(0xffb23b)
    .moveTo(-5, -10)
    .lineTo(110, -15)
    .stroke({ color: LIP, width: 3 });
  for (let x = 0; x <= 92; x += 16)
    g.poly([
      x,
      -1 - x * 0.035,
      x + 8,
      -9 - x * 0.035,
      x + 16,
      -10 - x * 0.035,
      x + 8,
      -1 - x * 0.035,
    ]);
  return g.fill(INK);
}

/** A branded pressure vessel with the real round stamped into the hub. */
export function boiler(round: Texture) {
  const body = new Container({ label: 'magazine' });
  const wheel = new Graphics()
    .poly([
      -29, -9, -17, -45, 3, -38, 18, -40, 24, -22, 34, -17, 30, 8, 20, 15, 17,
      35, -19, 33, -25, 10, -34, 4,
    ])
    .fill(0x518098)
    .stroke({ color: INK, width: 5, join: 'round' })
    .circle(0, 0, 31)
    .fill(RUST)
    .stroke({ color: INK, width: 5 })
    .circle(0, 0, 27)
    .fill(0xffad27)
    .circle(0, 0, 22)
    .fill(INK)
    .circle(0, 0, 18)
    .fill(0x4d2740)
    .arc(0, 0, 27, 3.4, 4.94)
    .stroke({ color: LIP, width: 4, cap: 'round' });
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    wheel.circle(27 * Math.cos(a), 27 * Math.sin(a), 2.4);
  }
  wheel.fill(INK);
  const shell = new Sprite(round);
  shell.label = 'ammunition crest';
  shell.anchor.set(0.5);
  shell.scale.set(38 / Math.max(1, round.width, round.height));
  body.addChild(wheel, shell);
  body.position.set(131, -34);
  return body;
}

/** A sprung steel tooth. The black sockets stay behind as gold rivets pop out. */
export function jawPlate(h: number) {
  const g = new Graphics()
    .poly([
      -15,
      3,
      -17,
      -h + 12,
      -8,
      -h + 4,
      11,
      -h - 5,
      16,
      -h + 2,
      12,
      -7,
      7,
      -1,
    ])
    .fill(0x465975)
    .stroke({ color: INK, width: 4, join: 'round' })
    .poly([-14, 0, -14, -h + 13, -7, -h + 5, 9, -h, -1, -9])
    .fill(0x90c0d1)
    .poly([-12, -6, -11, -h + 14, 9, -h + 2, -8, -h + 19])
    .fill(0xecffff)
    .poly([-15, -h + 14, -8, -h + 3, 11, -h - 4, 12, -h + 4, -6, -h + 12])
    .fill(0xffbb2d)
    .stroke({ color: INK, width: 2, join: 'round' })
    .poly([-5, -h + 5, 10, -h + 8, 5, -5, -8, -2])
    .fill(0x28445b);
  for (let i = 0; i < 4; i++) g.circle(-1, -7 - (i * (h - 16)) / 3, 5);
  return g.fill(INK);
}

/** A sheared-off bolt with a hot folding split under it. */
export function rivetHead() {
  return new Graphics({ label: 'rivet' })
    .poly([-4, -3, 0, -5, 5, -3, 4, 3, 0, 5, -5, 3])
    .fill(0xff8f15)
    .circle(-1, -1, 3.5)
    .fill(0xffef70)
    .circle(-2, -2, 1.6)
    .fill(0xfffbec);
}

/** A hairline in the enamel catches the heat of the exposed boiler. */
export function splitIron(h: number) {
  return new Graphics({ label: 'fracture' })
    .poly([
      -13,
      -h + 12,
      2,
      -h * 0.72,
      -3,
      -h * 0.54,
      13,
      -h * 0.34,
      0,
      -h * 0.36,
      3,
      -11,
      -8,
      1,
      -4,
      -12,
      -7,
      -h * 0.44,
      2,
      -h * 0.41,
      -10,
      -h * 0.56,
      -4,
      -h * 0.69,
    ])
    .fill(0xffdf62)
    .stroke({ color: 0x931e28, width: 1.8, join: 'round' });
}

/** Teeth, hot shavings and flying steel share the same point of impact. */
export function swarf() {
  return new Graphics({ label: 'sparks' })
    .poly([
      0, 0, -34, -38, -6, -15, -14, -56, 7, -17, 36, -64, 22, -18, 50, -41, 25,
      -5, 45, 0, 4, 7,
    ])
    .fill(0xff8534)
    .stroke({ color: INK, width: 2, join: 'round' })
    .poly([
      -18, -23, 0, -10, -7, -32, 9, -8, 23, -39, 17, -8, 34, -16, 13, 3, -2, 3,
    ])
    .fill(0xfff58c)
    .poly([-30, -45, -43, -76, -36, -70])
    .poly([36, -48, 60, -72, 45, -50])
    .poly([57, -20, 82, -28, 64, -16])
    .fill(LIP);
}

/** Curled steam follows the escaping piston, leaving Buttercup in the clear. */
export function blowOff() {
  return new Graphics({ label: 'pressure wave' })
    .poly([
      0, 0, 7, -65, 24, -51, 36, -101, 44, -77, 77, -160, 68, -97, 111, -113,
      81, -70, 148, -83, 105, -28, 172, -19, 134, 3,
    ])
    .fill(0x24bfd1)
    .stroke({ color: 0x16234c, width: 5, join: 'round' })
    .poly([
      8, -2, 13, -37, 26, -22, 37, -77, 43, -50, 64, -112, 53, -51, 88, -82, 71,
      -40, 116, -62, 78, -18, 154, -19, 113, -5,
    ])
    .fill(0xcdffff)
    .poly([18, -6, 49, -29, 40, -6, 81, -13, 71, -4])
    .fill(0xffffff)
    .poly([29, -96, 26, -132, 36, -125])
    .fill(0xc3f6ff)
    .poly([79, -128, 127, -181, 91, -124])
    .fill(0xffe375)
    .poly([96, -92, 134, -126, 126, -110])
    .fill(0xfffaf2);
}
