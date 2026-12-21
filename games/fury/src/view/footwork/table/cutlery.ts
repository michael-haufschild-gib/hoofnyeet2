import { Graphics } from 'pixi.js';

const INK = 0x321128;
const STEEL = 0x5989a0;
const POLISH = 0xe0ffff;
const ENAMEL = 0x1fcbb4;

/** Cast iron frame, lowered cone and chute, facing a glass on the left. */
export function citrusPress() {
  return new Graphics({ label: 'press' })
    .roundRect(58, -165, 26, 211, 12)
    .fill(INK)
    .roundRect(63, -162, 16, 204, 7)
    .fill(STEEL)
    .roundRect(65, -156, 5, 199, 2)
    .fill(POLISH)
    .roundRect(-12, -160, 104, 24, 9)
    .fill(INK)
    .roundRect(-8, -155, 95, 13, 6)
    .fill(ENAMEL)
    .roundRect(-78, 42, 176, 25, 10)
    .fill(INK)
    .roundRect(-73, 46, 166, 11, 6)
    .fill(ENAMEL)
    .poly([-91, 0, 79, 0, 52, 45, -55, 45])
    .fill(INK)
    .poly([-80, 3, 69, 3, 48, 37, -51, 37])
    .fill(STEEL)
    .poly([-74, 3, -59, 3, -35, 37, -47, 37])
    .fill(POLISH)
    .roundRect(-92, -9, 175, 20, 10)
    .fill(INK)
    .roundRect(-88, -4, 166, 8, 4)
    .fill(POLISH)
    .roundRect(-108, 12, 66, 24, 6)
    .fill(INK)
    .roundRect(-103, 16, 59, 12, 4)
    .fill(STEEL)
    .roundRect(-102, 16, 55, 5, 2)
    .fill(POLISH)
    .circle(26, 24, 9)
    .fill(INK)
    .circle(26, 24, 5)
    .fill(0xfdb316);
}

/** Top jaw. The piston and its contact point travel as one. */
export function juicingBlock() {
  return new Graphics({ label: 'squeeze' })
    .roundRect(-13, -81, 26, 76, 9)
    .fill(INK)
    .roundRect(-8, -76, 16, 56, 6)
    .fill(STEEL)
    .roundRect(-5, -72, 5, 50, 2)
    .fill(POLISH)
    .roundRect(-26, -85, 51, 23, 11)
    .fill(INK)
    .roundRect(-21, -80, 41, 14, 7)
    .fill(0xf14353)
    .roundRect(-19, -79, 35, 4, 2)
    .fill(0xffaca9)
    .poly([-86, -2, -44, -33, 40, -33, 86, -2])
    .fill(INK)
    .poly([-76, -3, -37, -28, 37, -28, 75, -3])
    .fill(ENAMEL)
    .roundRect(-92, -12, 184, 21, 10)
    .fill(INK)
    .roundRect(-86, -7, 172, 10, 4)
    .fill(POLISH);
}

/** Rim, upright highlights and a striped straw behind the parasol. */
export function cocktailGlass() {
  return new Graphics({ label: 'glass' })
    .poly([-61, -133, -43, 6, 44, 6, 62, -133], false)
    .stroke({ width: 12, color: INK })
    .poly([-61, -133, -43, 6, 44, 6, 62, -133], false)
    .stroke({ width: 6, color: 0x93dce6 })
    .poly([-42, -111, -34, -39], false)
    .stroke({ width: 7, color: POLISH })
    .poly([40, -85, 33, -35], false)
    .stroke({ width: 4, color: POLISH })
    .roundRect(-68, -139, 136, 13, 6)
    .fill(INK)
    .roundRect(-65, -137, 130, 7, 3)
    .fill(POLISH)
    .poly([23, -135, 33, -166], false)
    .stroke({ width: 14, color: INK })
    .poly([23, -135, 33, -166], false)
    .stroke({ width: 8, color: 0xff635d })
    .poly([28, -149, 31, -159], false)
    .stroke({ width: 8, color: 0xfff4c9 });
}

/** Full cocktail umbrella with scalloped paper panels and wooden shaft. */
export function cocktailParasol() {
  return new Graphics({ label: 'umbrella' })
    .roundRect(-4, -50, 8, 71, 3)
    .fill(INK)
    .roundRect(-2, -50, 4, 71, 2)
    .fill(0xf7b450)
    .poly([
      -66, 0, -33, -33, 0, -44, 37, -35, 68, 0, 40, -6, 19, 2, 0, -6, -24, 3,
      -43, -6,
    ])
    .fill(0xff5793)
    .stroke({ color: INK, width: 5, join: 'round' })
    .poly([-33, -30, 0, -40, -26, -1, -44, -9])
    .fill(0xffdb4b)
    .poly([4, -40, 33, -30, 39, -10, 20, -2])
    .fill(0xffdb4b)
    .circle(0, -48, 7)
    .fill(INK)
    .circle(0, -48, 4)
    .fill(0xffb345);
}
/** Polished telescoping rails are reused as fork tines, grinder hoses and piston rods. */
export function kitchenRail() {
  return new Graphics()
    .roundRect(-9, -3, 18, 106, 6)
    .fill(INK)
    .rect(-5, 0, 10, 100)
    .fill(STEEL)
    .rect(0, 0, 4, 100)
    .fill(POLISH)
    .rect(-5, 52, 10, 6)
    .fill(INK);
}

/** Join two moving pivots with one pre-painted rod. The axis runs down the grip. */
export function linkUtensil(
  part: Graphics | undefined,
  x: number,
  y: number,
  tx: number,
  ty: number,
  width = 1,
) {
  if (!part) return;
  const dx = tx - x;
  const dy = ty - y;
  const length = Math.sqrt(dx * dx + dy * dy);
  part.visible = length > 0;
  part.position.set(x, y);
  part.rotation = -Math.atan2(dx, dy);
  part.scale.set(width, length / 100);
}

/** The grabber opens downward, with its lip at the contact. */
export function meatFunnel() {
  return new Graphics({ label: 'intake' })
    .poly([-47, -4, -15, -40, -15, -54, 15, -54, 15, -40, 47, -4])
    .fill(INK)
    .poly([-38, -6, -11, -38, -11, -50, 11, -50, 11, -38, 38, -6])
    .fill(STEEL)
    .poly([6, -46, 6, -35, 19, -6, 28, -6, 10, -36, 10, -46])
    .fill(POLISH)
    .roundRect(-51, -10, 102, 17, 8)
    .fill(INK)
    .roundRect(-47, -6, 94, 8, 4)
    .fill(0xf03433)
    .rect(-40, -6, 53, 3)
    .fill(0xffba48);
}
