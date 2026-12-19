import { ease } from '../../../../../packages/core/src/index';
import { paintCycle, paintGrid, type PaintSource } from './paint-grid';

// The two sides of exposed water at equal time intervals. Behind a rail or
// column the stream ends, then resumes on the far side of the occluder.
type Cut = readonly [ax: number, ay: number, bx: number, by: number];
type Chute = readonly [seconds: number, count: number, ...cuts: Cut[]];

const SLIDES: readonly Chute[] = [
  [
    0.97,
    7,
    [291, 224, 292, 228],
    [242, 229, 247, 238],
    [192, 242, 208, 249],
    [153, 255, 184, 264],
    [136, 272, 175, 278],
    [159, 288, 182, 288],
    [216, 301, 218, 294],
    [281, 311, 284, 306],
  ],
  [
    0.58,
    4,
    [504, 413, 479, 412],
    [493, 425, 471, 427],
    [461, 441, 466, 453],
    [406, 462, 410, 473],
  ],
  [
    1.2,
    9,
    [374, 462, 381, 489],
    [333, 478, 348, 501],
    [296, 496, 323, 513],
    [273, 519, 314, 526],
    [295, 542, 332, 540],
    [345, 562, 362, 554],
    [390, 580, 407, 574],
    [405, 595, 434, 589],
    [421, 631, 461, 627],
  ],
  [
    1.62,
    12,
    [1335, 397, 1335, 401],
    [1289, 413, 1294, 418],
    [1256, 430, 1284, 428],
    [1284, 444, 1291, 438],
    [1327, 457, 1338, 449],
    [1361, 476, 1388, 468],
    [1360, 492, 1396, 490],
    [1327, 514, 1352, 518],
    [1278, 534, 1293, 541],
    [1224, 553, 1242, 559],
    [1195, 576, 1220, 577],
    [1174, 614, 1207, 612],
  ],
  [
    0.98,
    8,
    [820, 417, 821, 422],
    [796, 424, 800, 429],
    [774, 435, 784, 441],
    [766, 446, 780, 447],
    [782, 458, 790, 455],
    [813, 465, 818, 461],
    [842, 472, 845, 469],
    [847, 478, 856, 477],
  ],
  [
    0.58,
    5,
    [847, 478, 855, 478],
    [827, 484, 831, 488],
    [798, 492, 800, 497],
    [770, 501, 777, 504],
    [764, 510, 773, 510],
  ],
  [
    1.03,
    6,
    [854, 501, 859, 495],
    [873, 511, 885, 508],
    [863, 524, 878, 524],
    [835, 535, 843, 539],
    [798, 550, 810, 554],
    [782, 568, 799, 568],
    [778, 589, 794, 589],
  ],
  [
    0.5,
    7,
    [1056, 495, 1095, 491],
    [1049, 502, 1088, 498],
    [1044, 517, 1084, 515],
    [1040, 536, 1080, 533],
    [1036, 560, 1077, 557],
    [1031, 589, 1071, 588],
  ],
];

const BILE: readonly Chute[] = [
  [
    0.56,
    10,
    [99, 312, 102, 311],
    [116, 319, 140, 320],
    [126, 330, 173, 334],
    [132, 349, 184, 354],
    [136, 373, 192, 383],
    [138, 402, 195, 424],
  ],
  [
    0.47,
    11,
    [141, 411, 187, 426],
    [149, 423, 207, 435],
    [154, 442, 216, 453],
    [157, 466, 220, 475],
    [159, 493, 222, 502],
    [160, 527, 222, 539],
  ],
  [
    0.59,
    10,
    [1364, 326, 1366, 327],
    [1329, 337, 1341, 342],
    [1290, 351, 1333, 352],
    [1275, 373, 1326, 369],
    [1266, 409, 1321, 396],
    [1261, 456, 1320, 430],
  ],
  [
    0.42,
    8,
    [1268, 458, 1311, 444],
    [1250, 467, 1304, 452],
    [1242, 485, 1298, 470],
    [1237, 506, 1294, 497],
    [1231, 537, 1279, 531],
  ],
];

// Quadratic spans share a tangent at the midpoint between two cuts.
// Bake them once so all ribbons take the same turn at any frame rate.
function rails(cuts: readonly Cut[]) {
  const path: Cut[] = [];
  for (const [i, b] of cuts.entries()) {
    const a = cuts[i - 1] ?? b;
    const c = cuts[i + 1] ?? b;
    for (let j = 0; j < 6; j++) {
      const u = j / 6;
      const l = 0.5 * (1 - u) * (1 - u);
      const r = 0.5 * u * u;
      const m = 1 - l - r;
      path.push([
        l * a[0] + m * b[0] + r * c[0],
        l * a[1] + m * b[1] + r * c[1],
        l * a[2] + m * b[2] + r * c[2],
        l * a[3] + m * b[3] + r * c[3],
      ]);
    }
  }
  const end = cuts.at(-1);
  if (end) path.push(end);
  return path;
}

const TAPER = [0, 0.56, 0.86, 1, 0.77, 0] as const;

interface Ribbon {
  path: Cut[];
  phase: number;
  rate: number;
  length: number;
  across: number;
  radius: number;
}

/** Stretch the foam as the water accelerates through wider spaces between cuts.
 * @hot
 */
function stream(
  points: Float32Array,
  at: number,
  r: Ribbon,
  time: number,
  lane: number,
) {
  const head = paintCycle(time * r.rate + r.phase) * (1 + r.length);
  const across = r.across + 0.019 * Math.sin(21 * head + r.phase * 13);
  let row = 0;
  for (const taper of TAPER) {
    const p = head - r.length * (1 - row++ / (TAPER.length - 1));
    const idx = ease.linear(p) * (r.path.length - 1);
    const i = Math.floor(idx);
    const a = r.path[i];
    if (!a) break;
    const b = r.path[i + 1] ?? a;
    const k = idx - i;
    const ax = a[0] + (b[0] - a[0]) * k;
    const ay = a[1] + (b[1] - a[1]) * k;
    const dx = a[2] + (b[2] - a[2]) * k - ax;
    const dy = a[3] + (b[3] - a[3]) * k - ay;
    const x = ax + dx * across;
    const y = ay + dy * across;
    const wet = ease.linear((lane - y - 5) / 25);
    // Project the width normal to travel. The photographed sides of a bend
    // can point along its tangent, which would break thin foam into dots.
    const vx = (b[0] - a[0]) * (1 - across) + (b[2] - a[2]) * across;
    const vy = (b[1] - a[1]) * (1 - across) + (b[3] - a[3]) * across;
    const half =
      r.radius * Math.min(46, Math.max(24, Math.sqrt(dx * dx + dy * dy)));
    const radius = taper * half * wet * ease.linear(12 * Math.min(p, 1 - p));
    const normal = radius / Math.sqrt(vx * vx + vy * vy + 0.0001);
    points[at++] = x - vy * normal;
    points[at++] = Math.min(y + vx * normal, lane);
    points[at++] = x + vy * normal;
    points[at++] = Math.min(y - vx * normal, lane);
  }
  return at;
}

function release(
  trails: Ribbon[],
  path: Cut[],
  seconds: number,
  n: number,
  fine: boolean,
) {
  const shift = fine ? 0.41 : 0;
  const skew = fine ? 0.6 : 0;
  for (let j = 0; j < n; j++) {
    const size = paintCycle((j + 1) * 0.73);
    trails.push({
      path,
      phase: paintCycle(j / n + 0.31 * seconds + shift),
      rate: (0.78 + size * 0.31) / seconds,
      length: (0.12 + 0.18 * size) / Math.max(0.74, seconds),
      across: 0.17 + 0.66 * paintCycle(0.618 * j + seconds + skew),
      radius: fine ? 0.133 : 0.049 + 0.027 * size,
    });
  }
}

function ribbons(
  art: PaintSource,
  count: number,
  x: number,
  y: number,
  fine: boolean,
) {
  const mesh = paintGrid(
    art.picture,
    fine ? 'spindrift' : 'runoff',
    1,
    TAPER.length - 1,
    count,
    fine ? 0.32 : 0.43,
  );
  const uvs = mesh.geometry.uvs;
  const dy = fine ? 2.6 : 1.73;
  for (let i = 0; i < uvs.length; i += 2) {
    const row = Math.floor(i / 4) % TAPER.length;
    uvs[i] = (x + ((i % 4) - 1) * 2.7) / art.width;
    uvs[i + 1] = (y + row * dy) / art.height;
  }
  return mesh;
}

/** @hot */
function pour(
  points: Float32Array,
  trails: Ribbon[],
  time: number,
  lane: number,
) {
  let at = 0;
  for (const r of trails) at = stream(points, at, r, time, lane);
}

type Course = {
  chutes: readonly Chute[];
  light: readonly [number, number];
  shade: readonly [number, number];
};

const FLUME: Course = {
  chutes: SLIDES,
  light: [1060, 496],
  shade: [1052, 528],
};
const STOMACH: Course = { chutes: BILE, light: [172, 342], shade: [149, 362] };

/** Traveling crests, each carrying a sliver of the painting's own foam. */
export class WaterChutes {
  readonly mesh;
  readonly spindrift;
  private readonly trails: Ribbon[] = [];
  private readonly shadows: Ribbon[] = [];

  constructor(art: PaintSource, realm: 'afterlife' | 'gut' | Course) {
    const { chutes, light, shade } =
      realm === 'afterlife' ? FLUME : realm === 'gut' ? STOMACH : realm;
    for (const [seconds, count, ...cuts] of chutes) {
      const path = rails(cuts);
      release(this.trails, path, seconds, count, false);
      release(this.shadows, path, seconds, Math.ceil(count * 0.7), true);
    }
    this.mesh = ribbons(art, this.trails.length, light[0], light[1], false);
    this.spindrift = ribbons(
      art,
      this.shadows.length,
      shade[0],
      shade[1],
      true,
    );
  }

  /** @hot */
  frame(time: number, tier: number, lane: number) {
    this.spindrift.visible = tier < 2;
    if (tier < 2)
      pour(this.spindrift.geometry.positions, this.shadows, time, lane);
    pour(this.mesh.geometry.positions, this.trails, time, lane);
  }
}
