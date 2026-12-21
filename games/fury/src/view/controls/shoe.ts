import { Container, Graphics } from 'pixi.js';
import type { Side } from '../../sim/types/types';

const INK = 0x210e21;

/** One last for the rubber, the timing rings and the cuts that keep the blood on the key. */
export function hoofOutline(
  ink: Graphics,
  side: Side,
  width: number,
  height: number,
  inset = 0,
) {
  ink.x = side === 1 ? width : 0;
  ink.scale.x = -side;
  const x = inset;
  const w = width - 2 * x;
  const h = height - 2 * x;
  const end = x + w;
  const sole = x + h;
  const toe = Math.min(w * 0.23, h * 0.51);
  const heel = Math.min(w * 0.12, h * 0.25);
  const taper = Math.min(w * 0.074, h * 0.19);
  return ink
    .moveTo(x + toe, x + h * 0.04)
    .quadraticCurveTo(x + w * 0.6, x - 0.025 * h, end - heel, x + 0.017 * h)
    .quadraticCurveTo(end + 0.14 * heel, x + 0.04 * h, end, x + heel)
    .lineTo(end - taper, sole - heel * 0.86)
    .quadraticCurveTo(end - taper - heel * 0.13, sole, end - taper - heel, sole)
    .lineTo(x + toe, sole - h * 0.034)
    .quadraticCurveTo(x, sole - h * 0.05, x, x + h * 0.52)
    .quadraticCurveTo(x, x + h * 0.08, x + toe, x + h * 0.04)
    .closePath();
}

function ferrule(ink: Graphics, w: number, h: number, e: number) {
  const x = w * 0.156;
  const well = w * 0.205;
  const end = w * 0.265;
  ink
    .moveTo(end, h * 0.18)
    .quadraticCurveTo(w * 0.056, h * 0.08, w * 0.05, h * 0.49)
    .quadraticCurveTo(w * 0.05, h * 0.913, end, h * 0.81)
    .stroke({ color: INK, width: e * 1.12, cap: 'round', alpha: 0.42 })
    .moveTo(well, h * 0.17)
    .quadraticCurveTo(w * 0.072, h * 0.12, w * 0.075, h * 0.5)
    .quadraticCurveTo(w * 0.072, h * 0.88, well, h * 0.83)
    .lineTo(end, h * 0.5)
    .closePath()
    .fill({ color: INK, alpha: 0.26 })
    .circle(x, h * 0.18, e * 0.95)
    .circle(x, h * 0.82, e * 0.95)
    .fill(0xffd586)
    .stroke({ color: INK, width: e * 0.47 })
    .circle(x, h * 0.18, e * 0.35)
    .circle(x, h * 0.82, e * 0.35)
    .fill(INK);
}

function luster(ink: Graphics, w: number, h: number, e: number) {
  ink
    .moveTo(w * 0.06, h * 0.42)
    .quadraticCurveTo(w * 0.08, h * 0.12, w * 0.27, h * 0.11)
    .lineTo(w * 0.86, h * 0.085)
    .quadraticCurveTo(w * 0.982, h * 0.065, w * 0.932, h * 0.29)
    .quadraticCurveTo(w * 0.47, h * 0.28, w * 0.22, h * 0.5)
    .closePath()
    .fill({ color: 0xffffff, alpha: 0.2 })
    .moveTo(w * 0.104, h * 0.15)
    .quadraticCurveTo(w * 0.15, h * 0.083, w * 0.32, h * 0.078)
    .stroke({ color: 0xfffbe4, width: e * 1.34, cap: 'round' })
    .circle(w * 0.36, h * 0.075, e * 0.65)
    .fill(0xfffbe4)
    .moveTo(w * 0.777, h * 0.919)
    .quadraticCurveTo(w * 0.86, h * 0.935, w * 0.88, h * 0.81)
    .stroke({ color: 0xfff6ca, width: e * 0.72, cap: 'round', alpha: 0.74 });
  for (let i = 0; i < 3; i += 1) {
    const x = w * (0.61 + i * 0.052);
    ink.moveTo(x, h * 0.912).lineTo(x + w * 0.029, h * 0.82);
  }
  ink.stroke({ color: INK, width: e * 1.1, alpha: 0.38, cap: 'round' });
}

// The opaque face covers this rectangle throughout the spring's travel.
// Keep the tip, heel, bevel and a full tenth of the height for the press.
function spareRubber(ink: Graphics, w: number, h: number, e = 0) {
  const iw = w - 3.1 * e;
  const ih = h - 5.28 * e;
  if (iw < 24 || ih < 20) return;
  ink
    .rect(1.55 * e + iw * 0.14, 1.55 * e + ih * 0.16, iw * 0.67, ih * 0.58)
    .cut();
}

/** Pressed lacquer on a thick sole. The heel tapers into the gap around Special. */
export function bootKey(
  base: Graphics,
  face: Graphics,
  side: Side,
  w: number,
  h: number,
  e: number,
  tone: number,
) {
  hoofOutline(base.clear(), side, w, h).fill(tone);
  spareRubber(base, w, h);
  hoofOutline(base, side, w, h).stroke({ color: INK, width: e * 1.72 });
  hoofOutline(base, side, w, h).fill({ color: INK, alpha: 0.59 });
  spareRubber(base, w, h);
  hoofOutline(face.clear(), side, w, h).fill(tone);
  spareRubber(face, w, h, e);
  hoofOutline(face, side, w, h).stroke({ color: INK, width: e * 1.45 });
  hoofOutline(face, side, w, h, e).fill({ color: INK, alpha: 0.23 });
  spareRubber(face, w, h, e);
  hoofOutline(face, side, w, h, e).stroke({
    color: 0xffefbd,
    width: e * 0.78,
    alpha: 0.6,
  });
  hoofOutline(face, side, w, h - e * 2.18, e * 1.55).fill(tone);
  luster(face, w, h, e);
  ferrule(face, w, h, e);
}

const MAX_RINGS = 6;

/** Precut silhouettes. Expanding one for an approaching enemy only changes its transform. */
export class StrikeRings extends Container {
  private readonly live = new Graphics();
  private readonly approaching: Graphics[] = [];

  constructor() {
    super();
    for (let i = 0; i < MAX_RINGS; i += 1)
      this.approaching.push(this.addChild(new Graphics()));
    this.addChild(this.live);
  }

  /** The outermost rim is the timing signal, always clear of the paint. */
  fit(side: Side, w: number, h: number, unit: number, color: number) {
    this.scale.x = -side;
    this.x = side === 1 ? w : 0;
    hoofOutline(this.live.clear(), -1, w, h, 3.5 * unit).stroke({
      color,
      width: 5 * unit,
    });
    for (const [i, ring] of this.approaching.entries()) {
      hoofOutline(ring.clear(), -1, w, h).stroke({
        color: 0xfff9d8,
        width: unit * (i === 0 ? 3 : 2),
      });
      ring.position.set(w / 2, h / 2);
      ring.pivot.set(w / 2, h / 2);
    }
  }

  /** The nearest approaching blow gets the thickest line. */
  cue(times: readonly number[], live: boolean, span: number, unit: number) {
    this.live.visible = live;
    this.visible = live || times.length > 0;
    if (!this.visible) return;
    for (let i = 0; i < this.approaching.length; i += 1) {
      const ring = this.approaching[i];
      if (!ring) continue;
      const due = times[i];
      ring.visible = due !== undefined;
      if (due === undefined) continue;
      const h = ring.pivot.y;
      const full = 1 - Math.max(0, due) / span;
      const pad = 4 * unit + (1 - full) * (h * 0.8 - 4 * unit);
      ring.scale.set(Math.max(0, 1 - pad / ring.pivot.x), 1 - pad / h);
      ring.alpha = 0.25 + full * 0.5;
    }
  }
}
