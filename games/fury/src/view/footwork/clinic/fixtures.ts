import { Graphics } from 'pixi.js';

const ink = 0x311227;
const brass = 0xffae17;
const shine = 0xfff6be;

/** The front gum hides the skeleton until the molar drags it over the lip. */
export function lowerGum() {
  const g = new Graphics({ label: 'gum' });
  for (const side of [-1, 1]) {
    const x = 108 * side;
    g.roundRect(x - 32, -45, 64, 85, 23)
      .fill(ink)
      .roundRect(x - 27, -39, 54, 67, 19)
      .fill(0xffebba)
      .roundRect(x - 24, -37, 40, 45, 16)
      .fill(0xffffeb)
      .ellipse(x, 8, 33, 17)
      .fill(0xd03557);
  }
  return g
    .moveTo(-151, -7)
    .bezierCurveTo(-98, 14, -61, 44, -10, 18)
    .bezierCurveTo(44, 52, 93, 9, 151, -7)
    .bezierCurveTo(161, 96, 87, 111, 4, 94)
    .bezierCurveTo(-80, 111, -161, 74, -151, -7)
    .fill(0xa52d55)
    .stroke({ width: 7, color: ink })
    .moveTo(-146, -2)
    .bezierCurveTo(-56, 38, -55, 44, -10, 22)
    .bezierCurveTo(40, 60, 110, 9, 146, -2)
    .bezierCurveTo(112, 48, 2, 98, -146, -2)
    .fill(0xfc6d84)
    .ellipse(-66, 45, 18, 5)
    .ellipse(22, 55, 8, 5)
    .fill(0xffcdce);
}

/** One articulated tie joins the patient to the extracted tooth or the rider to a stirrup. */
export function strap(label: string) {
  return new Graphics({ label })
    .roundRect(-7, 0, 14, 100, 6)
    .fill(ink)
    .roundRect(-4, 1, 8, 98, 4)
    .fill(0xde4c3d)
    .roundRect(-3, 2, 3, 84, 1.5)
    .fill(0xffc483)
    .circle(0, 6, 9)
    .fill(ink)
    .circle(0, 6, 6)
    .fill(brass);
}

/** Length and angle measured between the moving joints, no new path on a tug. */
export function fasten(
  part: Graphics,
  x: number,
  y: number,
  toX: number,
  toY: number,
  width = 1,
) {
  const dx = toX - x,
    dy = toY - y;
  const gap = Math.sqrt(dx * dx + dy * dy);
  part.visible = gap > 1;
  part.position.set(x, y);
  part.rotation = -Math.atan2(dx, dy);
  part.scale.set(width, gap / 100);
}

/** A reserved seat for the winner of the lot, complete with leaded brass studs. */
export function rostrum() {
  const g = new Graphics({ label: 'rostrum' })
    .roundRect(-210, -5, 420, 90, 28)
    .fill(ink)
    .roundRect(-201, 5, 402, 71, 23)
    .fill(0x8e3335)
    .roundRect(-192, 8, 384, 18, 9)
    .fill(0xcd643c)
    .roundRect(-227, -15, 454, 26, 13)
    .fill(ink)
    .roundRect(-221, -10, 442, 13, 7)
    .fill(brass)
    .roundRect(-211, -9, 422, 4, 2)
    .fill(shine);
  for (const x of [-167, -108, 108, 167])
    g.circle(x, 41, 13)
      .fill(ink)
      .circle(x, 41, 8)
      .fill(brass)
      .circle(x - 3, 39, 3)
      .fill(shine);
  return g
    .circle(0, 35, 45)
    .fill(ink)
    .circle(0, 35, 39)
    .fill(0xffce40)
    .star(0, 35, 6, 27, 14)
    .fill(0xce4937);
}

/** A projection against slow-moving amber pins, with the stripe curved towards the head pin. */
export function lane() {
  const g = new Graphics({ label: 'lane' })
    .poly([-288, -107, -66, -107, 298, 152, -95, 152])
    .fill(ink)
    .poly([-278, -101, -70, -101, 279, 145, -88, 145])
    .fill(0xb4532e)
    .poly([-261, -93, -84, -93, 246, 136, -75, 136])
    .fill(0xf6ac4b);
  for (let i = 0; i < 6; i++)
    g.poly([-251 + 32 * i, -93, -68 + 60 * i, 136], false).stroke({
      width: 3,
      color: 0xd27d35,
    });
  for (let j = -1; j <= 1; j++) {
    const x = j * 49;
    g.poly([x, 85, x - 31, 54, x + 5, 64, x - 14, 64]).fill(0x844230);
  }
  return g;
}

/** The prize comes forward on a folded silk ribbon. */
export function winner() {
  return new Graphics({ label: 'gold' })
    .poly([-56, -88, -18, -93, 7, -39, 26, -94, 62, -84, 16, 5, -16, 5])
    .fill(0x3479de)
    .stroke({ width: 5, color: ink })
    .poly([-45, -86, -33, -89, -7, -24, 1, -16, -5, -13])
    .fill(0x93e8fb)
    .circle(0, 0, 65)
    .fill(ink)
    .circle(0, 0, 60)
    .fill(0xff9e10)
    .circle(0, -2, 54)
    .fill(0xffed78)
    .circle(0, 0, 47)
    .fill(brass)
    .circle(0, 0, 42)
    .fill(0xffc822)
    .star(0, 0, 5, 40, 22)
    .fill(0xaf5127)
    .star(0, -4, 5, 37, 18)
    .fill(shine)
    .ellipse(34, -37, 8, 5)
    .circle(-37, 36, 5)
    .fill(0xffffff);
}

/** Two rail halves, with pennants on the side facing the bull ring. */
export function fence(left: boolean) {
  const g = new Graphics({ label: left ? 'rail left' : 'rail right' });
  for (let j = 0; j < 2; j++) {
    const y = j * 48;
    g.roundRect(-126, y - 15, 252, 30, 6)
      .fill(ink)
      .roundRect(-121, y - 10, 242, 20, 5)
      .fill(0x9d4637)
      .roundRect(-117, y - 8, 234, 9, 3)
      .fill(0xeb8745);
  }
  g.roundRect(-90, -35, 33, 126, 10)
    .fill(ink)
    .roundRect(-85, -31, 23, 116, 7)
    .fill(0xc76a39)
    .circle(-73, -4, 5)
    .circle(-73, 41, 5)
    .fill(brass);
  for (const x of [-23, 30, 83]) {
    g.poly([x - 22, -7, x + 22, -7, x, 31])
      .fill(x === 30 ? brass : 0xec305a)
      .stroke({ color: ink, width: 4, join: 'round' });
  }
  return g;
}

/** The sole and heel are separate from the heart, so each stirrup can trail the buck. */
export function boot(label: string) {
  return new Graphics({ label })
    .moveTo(-14, -8)
    .lineTo(14, -8)
    .lineTo(15, 22)
    .bezierCurveTo(31, 39, 42, 20, 45, 43)
    .lineTo(-17, 43)
    .lineTo(-14, -8)
    .fill(0xad472d)
    .stroke({ color: ink, width: 5 })
    .roundRect(-19, -9, 37, 11, 4)
    .fill(brass)
    .roundRect(-19, 39, 65, 8, 3)
    .fill(ink)
    .circle(-4, 24, 10)
    .fill(ink)
    .circle(-4, 24, 7)
    .fill(brass)
    .circle(-6, 21, 3)
    .fill(shine);
}
