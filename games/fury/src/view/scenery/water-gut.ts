import { ease } from '../../../../../packages/core/src/index';
import { paintCycle, paintGrid, type PaintSource } from './paint-grid';

// The falls sit outside a portrait crop. Inside it the arches squeeze a
// hanging thread of bile onto the fold, roof or bridge directly underneath.
const FOLDS = [
  // drip point, half span, slope, fall distance, drift, seconds per squeeze
  [422, 217, 29, -0.56, 72, 3, 2.11],
  [530, 179, 58, -0.43, 85, -4, 3.08],
  [585, 304, 57, -0.17, 118, -4, 2.72],
  [732, 384, 33, 0.52, 108, -5, 2.43],
] as const;
type Fold = (typeof FOLDS)[number];

// Pin the collar on all four sides. The upper and lower walls move in
// opposition as the contraction passes, keeping the light painted on them.
const BANDS = [
  [-76, 0],
  [-56, -0.36],
  [-37, -0.72],
  [-17, 0.29],
  [0, 1],
  [9, 0.48],
  [19, 0],
] as const;
const ACROSS = 8;
const PINCH = 0.56;
const SPLITS = 3;
const HANG = [
  // fraction down, width at rest, width in free fall
  [0, 0.76, 0],
  [0.18, 0.36, 0.57],
  [0.39, 0.17, 0.81],
  [0.59, 0.36, 1],
  [0.75, 0.85, 0.94],
  [0.86, 1, 0.76],
  [0.96, 0.58, 0.4],
  [1, 0, 0],
] as const;

function folds(art: PaintSource) {
  const mesh = paintGrid(
    art.picture,
    'folds',
    ACROSS,
    BANDS.length - 1,
    FOLDS.length,
    1,
  );
  const uvs = mesh.geometry.uvs;
  let i = 0;
  for (const [x, y, half, slope] of FOLDS) {
    for (const [height] of BANDS) {
      for (let j = 0; j <= ACROSS; j++) {
        const along = half * ((2 * j) / ACROSS - 1);
        uvs[i++] = (x + along) / art.width;
        uvs[i++] = (y + height + along * slope) / art.height;
      }
    }
  }
  return mesh;
}

function slime(art: PaintSource) {
  const mesh = paintGrid(
    art.picture,
    'bile',
    1,
    HANG.length - 1,
    FOLDS.length * SPLITS,
    0.86,
  );
  const uvs = mesh.geometry.uvs;
  let i = 0;
  for (let k = 0; k < FOLDS.length * SPLITS; k++) {
    for (const [v, w] of HANG) {
      uvs[i++] = (154 - 11 * w) / art.width;
      uvs[i++] = (369 - 29 * v) / art.height;
      uvs[i++] = (154 + 17 * w) / art.width;
      uvs[i++] = (369 - 29 * v) / art.height;
    }
  }
  return mesh;
}

/** The contraction reaches the grip just before the neck parts.
 * @hot
 */
function pressure(phase: number) {
  return 4.9 * Math.sin((phase - 0.25) * 2 * Math.PI);
}

/** @hot */
function squeeze(points: Float32Array, i: number, fold: Fold, phase: number) {
  const [x, y, half, slope] = fold;
  for (let j = 0; j <= ACROSS; j++) {
    const u = (2 * j) / ACROSS - 1;
    const along = half * u;
    const swell = (1 - u * u) * pressure(phase - 0.32 * u);
    let offset = i + 2 * j;
    for (const [height, weight] of BANDS) {
      const shift = weight * swell;
      points[offset] = x + along - shift * u;
      points[offset + 1] = y + height + along * slope + shift;
      offset += 2 * (ACROSS + 1);
    }
  }
  return i + 2 * BANDS.length * (ACROSS + 1);
}

/** The contact patch flattens, then divides into two small jets.
 * @hot
 */
function spit(
  points: Float32Array,
  i: number,
  side: number,
  age: number,
  x: number,
  y: number,
  lane: number,
) {
  const t = ease.linear(age / (0.31 + 0.045 * side));
  const px = x + side * (2 + 17 * t);
  const py = y - (45 + 9 * side) * t * (1 - t);
  const r = 3.5 * ease.outQuad(6 * t) * (1 - t);
  for (const [v, , width] of HANG) {
    const dy = r * (v - 0.5) * 2.6;
    const cx = px + side * dy * (2 * t - 1);
    points[i++] = cx - r * width;
    points[i++] = Math.min(lane, py + dy);
    points[i++] = cx + r * width;
    points[i++] = Math.min(lane, py + dy);
  }
  return i;
}

/** Hang from the moving fold, release at maximum stretch, then fall under gravity.
 * @hot
 */
function trickle(
  points: Float32Array,
  i: number,
  fold: Fold,
  phase: number,
  lane: number,
) {
  const [x, y, , , height, drift, period] = fold;
  const load = ease.outQuad(phase / PINCH);
  const age = Math.max(0, phase - PINCH) * period;
  const snap = ease.outQuad(age / 0.12);
  const contact = Math.sqrt((2 * (height - 28)) / 710);
  const fall = ease.inQuad(age / contact);
  const spread = ease.linear((age - contact) / 0.09);
  const top = y + pressure(Math.min(phase, PINCH));
  const end = y + height;
  const length = load * (9 + 16 * ease.inCubic(phase / PINCH));
  const tip = (top + length) * (1 - fall) + end * fall;
  const tail = (tip - top) * (1 - snap) + 15 * snap;
  const r = 6.2 * load * (1 + spread) * (1 - spread);
  for (const [v, cling, loose] of HANG) {
    const width = r * (cling + snap * (loose - cling));
    const cx = x + drift * fall + v * Math.sin(phase * 15) * (1 - snap);
    const cy = Math.min(lane, tip - (1 - spread) * tail * (1 - v));
    points[i++] = cx - width;
    points[i++] = cy;
    points[i++] = cx + width;
    points[i++] = cy;
  }
  i = spit(points, i, -1, age - contact, x + drift, end, lane);
  return spit(points, i, 1, age - contact, x + drift, end, lane);
}

/** Anchored pressure waves and the drops they release in the nave. */
export class GutFlow {
  readonly lining;
  readonly drops;

  constructor(art: PaintSource) {
    this.lining = folds(art);
    this.drops = slime(art);
  }

  /** @hot */
  frame(time: number, lane: number) {
    const wall = this.lining.geometry.positions;
    const bile = this.drops.geometry.positions;
    let w = 0;
    let b = 0;
    for (const fold of FOLDS) {
      const phase = paintCycle(time / fold[6] + fold[0] * 0.019);
      w = squeeze(wall, w, fold, phase);
      b = trickle(bile, b, fold, phase, lane);
    }
  }
}
