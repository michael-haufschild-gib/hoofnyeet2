import { ease } from '../../../../../packages/core/src/index';
import { paintCycle, paintGrid, type PaintSource } from './paint-grid';

import { reefDrift } from './water-reef';

/** Paintings with water or another liquid. */
export type WetWorld = 'afterlife' | 'reef' | 'gut';

type Source = readonly [
  x: number,
  y: number,
  width: number,
  height: number,
  count: number,
];

const POOL: readonly Source[] = [
  [438, 630, 32, 23, 7],
  [1190, 614, 31, 23, 7],
  [786, 590, 16, 12, 4],
  [1050, 588, 24, 16, 5],
];

const FROTH: readonly Source[] = [
  [144, 406, 22, 17, 4],
  [195, 423, 24, 17, 4],
  [189, 535, 40, 28, 8],
  [1317, 436, 23, 18, 4],
  [1264, 456, 24, 18, 4],
  [1247, 532, 38, 25, 8],
];

const VENTS: readonly Source[] = [
  [71, 400, 12, 295, 6],
  [187, 406, 10, 180, 4],
  [638, 518, 17, 305, 9],
  [894, 434, 15, 256, 7],
  [1325, 396, 13, 293, 6],
];

interface Bead {
  kind: 'jet' | 'air' | 'wake' | 'froth';
  x: number;
  y: number;
  height: number;
  reach: number;
  radius: number;
  phase: number;
  rate: number;
}

const SOURCES = { afterlife: POOL, gut: FROTH, reef: VENTS };

function splash(source: Source, i: number, realm: WetWorld): Bead {
  const air = realm === 'reef';
  const [x, y, w, h, count] = source;
  const size = paintCycle(i * 0.63 + x * 0.01);
  const rise = h * (0.56 + 0.44 * paintCycle(4.33 * i + x * 0.03));
  return {
    kind: air ? 'air' : realm === 'gut' ? 'froth' : 'jet',
    x,
    y,
    height: air ? h : rise,
    reach: (i % 2 ? 1 : -1) * w * (0.59 + 0.84 * size),
    radius: air ? 2.5 + size * 4.6 : 1.34 + size * 1.2,
    phase: paintCycle(i / count + x * 0.014),
    rate: air ? (48 + 27 * size) / h : 0.76 / Math.sqrt((8 * rise) / 690),
  };
}

function releases(realm: WetWorld) {
  const beads: Bead[] = [];
  for (const source of SOURCES[realm]) {
    for (let i = 0; i < source[4]; i++) beads.push(splash(source, i, realm));
  }
  if (realm === 'afterlife') {
    for (const [x, y, radius] of [
      [265, 628, 24],
      [575, 641, 20],
      [829, 624, 15],
      [870, 646, 18],
      [925, 629, 14],
      [973, 620, 18],
      [1046, 632, 26],
      [1120, 644, 19],
    ] as const) {
      beads.push({
        kind: 'wake',
        x,
        y,
        radius,
        reach: 0,
        height: 0,
        phase: paintCycle(x * 0.017),
        rate: 0.43 + 0.2 * paintCycle(y * 0.74),
      });
    }
  }
  return beads;
}

// Horizontal rows through an almost circular cross-section.
const ROUND = [
  [-1, 0],
  [-0.74, 0.68],
  [-0.24, 0.97],
  [0.32, 0.95],
  [0.79, 0.61],
  [1, 0],
] as const;

// Air reflects a bright arc while the centre still shows the deep water.
const RIM = [
  [0, 1],
  [0.707, 0.707],
  [1, 0],
  [0.707, -0.707],
  [0, -1],
  [-0.707, -0.707],
  [-1, 0],
  [-0.707, 0.707],
  [0, 1],
] as const;

function sampleFoam(b: Bead, realm: WetWorld) {
  if (b.kind === 'air') return [378, 76, 2.8, 3.2] as const;
  if (realm === 'gut') return [172, 346, 3, 3] as const;
  return [434, 631, 4, 3] as const;
}

function spray(art: PaintSource, realm: WetWorld, beads: readonly Bead[]) {
  const rows = realm === 'reef' ? RIM : ROUND;
  const mesh = paintGrid(
    art.picture,
    'spray',
    1,
    rows.length - 1,
    beads.length,
    realm === 'reef' ? 0.49 : 0.68,
  );
  const uv = mesh.geometry.uvs;
  let i = 0;
  for (const b of beads) {
    const [x, y, rx, ry] = sampleFoam(b, realm);
    for (const [v, u] of rows) {
      uv[i++] = (x - u * rx) / art.width;
      uv[i++] = (y + v * ry) / art.height;
      uv[i++] = (x + u * rx) / art.width;
      uv[i++] = (y + v * ry) / art.height;
    }
  }
  return mesh;
}

/** The lip of the splash opens into a thin expanding crescent.
 * @hot
 */
function ripple(
  points: Float32Array,
  i: number,
  x: number,
  y: number,
  radius: number,
  age: number,
) {
  for (const [v, u] of ROUND) {
    const px = x + v * radius * (1 + 6 * age);
    const py = y + (2 - 2 * v * v) * age;
    points[i++] = px;
    points[i++] = py - u * (1 - age);
    points[i++] = px;
    points[i++] = py + u * (1 - age);
  }
}

/** A low bow wave travels outwards from each bath ghost.
 * @hot
 */
function wake(
  points: Float32Array,
  i: number,
  b: Bead,
  age: number,
  lane: number,
) {
  const width = b.radius * (0.72 + age);
  const foam =
    0.8 * ease.linear((lane - b.y - 6) / 23) * Math.sin(Math.PI * age);
  for (const [v, u] of ROUND) {
    const x = b.x + width * v;
    const y = b.y + u * u * (2 + 3 * age);
    points[i++] = x;
    points[i++] = y - u * foam;
    points[i++] = x;
    points[i++] = y + u * foam;
  }
}

/** @hot */
function bead(
  points: Float32Array,
  i: number,
  x: number,
  y: number,
  radius: number,
  stretch: number,
  tilt: number,
) {
  for (const [v, u] of ROUND) {
    const px = x + v * tilt;
    const py = y + v * radius * stretch;
    points[i++] = px - u * radius;
    points[i++] = py;
    points[i++] = px + u * radius;
    points[i++] = py;
  }
}

/** Gravity fixes flight time from launch height and stretches the jet at its fastest.
 * @hot
 */
function leap(
  points: Float32Array,
  i: number,
  b: Bead,
  age: number,
  lane: number,
) {
  const t = Math.min(1, age / 0.76);
  const x = b.x + b.reach * (0.31 + t);
  const y = b.y - b.height * 4 * t * (1 - t);
  const wet = ease.linear((lane - y - 5) / 24);
  const froth = b.kind === 'froth' ? ease.outQuad((1 - t) * 2) : 1;
  const r = b.radius * wet * froth;
  if (t === 1) {
    ripple(points, i, x, y, r, (age - 0.76) / 0.24);
    return;
  }
  const down = 2 * t - 1;
  const tilt = Math.sign(b.reach) * down * r;
  bead(
    points,
    i,
    x,
    y,
    r * ease.outQuad(t * 7),
    1 + 0.76 * Math.abs(down),
    tilt,
  );
}

/** Air escapes from a vent, reaches terminal velocity, then dissolves towards the surface.
 * @hot
 */
function rise(
  points: Float32Array,
  i: number,
  b: Bead,
  age: number,
  time: number,
  lane: number,
) {
  const wave = reefDrift(time, b.x);
  const drift = Math.sin(age * 27 + b.phase * 17) + 2.4 * wave;
  const x = b.x + age * b.reach + Math.min(age * 7, 1) * drift * 3.8;
  const y = b.y - b.height * age * ease.outQuad(age * 8);
  const film = ease.linear(
    Math.min(age * 9, (1 - age) * 6, (lane - y - 9) / 25),
  );
  const r = b.radius * film;
  const stretch = 1 + 0.12 * wave;
  for (const [v, u] of RIM) {
    const inner = r * (0.82 - 0.17 * Math.max(0, u - v));
    points[i++] = x + u * r;
    points[i++] = y + v * r * stretch;
    points[i++] = x + u * inner;
    points[i++] = y + v * inner * stretch;
  }
}

/** Arcs from the channel lips, air vents and wakes around the bathers. */
export class WaterFoam {
  readonly mesh;
  private readonly beads: Bead[];

  constructor(panel: PaintSource, realm: WetWorld) {
    this.beads = releases(realm);
    this.mesh = spray(panel, realm, this.beads);
  }

  /** @hot */
  frame(time: number, lane: number) {
    const points = this.mesh.geometry.positions;
    let i = 0;
    for (const b of this.beads) {
      const age = paintCycle(time * b.rate + b.phase);
      if (b.kind === 'air') rise(points, i, b, age, time, lane);
      else if (b.kind === 'wake') wake(points, i, b, age, lane);
      else leap(points, i, b, age, lane);
      i += 4 * (b.kind === 'air' ? RIM.length : ROUND.length);
    }
  }
}
