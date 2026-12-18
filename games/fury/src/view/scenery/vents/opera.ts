import type { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintCycle, type PaintSource } from '../paint-grid';
import { fleck, flecks, ventImpulse } from './marks';
import { MountainOrchestra } from './orchestra';
import { VolcanoOrgan } from './organ';
import { LavaArcs } from './spurt';
import { VentSteam } from './steam';

const COLOURS = [
  [342, 166],
  [310, 228],
  [370, 131],
  [329, 217],
  [349, 154],
] as const;
const FLARE = [
  [-139, 58, 118, 1.06, 0.25, 3.3],
  [127, 72, 190, 1.29, 0.32, 3.6],
  [226, 98, 149, 1.37, 0.22, 3.2],
  [295, 142, 104, 1.41, 0.21, 2.7],
] as const;
const DRIFTS = [
  [306, 232, 191, 217, 81],
  [318, 217, 279, 118, 42],
  [322, 221, 353, 92, 71],
  [341, 221, 472, 93, 91],
  [342, 221, 520, 189, 138],
  [359, 222, 458, 222, 109],
] as const;
const LAVA = [
  [
    [297, 241],
    [284, 274],
    [265, 290],
    [258, 318],
    [229, 347],
    [190, 356],
  ],
  [
    [175, 389],
    [147, 404],
    [126, 414],
    [111, 422],
    [103, 442],
    [76, 456],
  ],
  [
    [511, 456],
    [527, 477],
    [546, 492],
    [565, 502],
    [583, 511],
    [608, 516],
  ],
] as const;
const RUNS = 3;
const LOBS = 15;
const RUNOFF = DRIFTS.length + LOBS;

/** Ejecting rock follows the painting's arches even between chords.
 * @hot
 */
function sparks(points: Float32Array, time: number, lane: number) {
  let at = 0;
  for (const [x, y, tx, ty, h] of DRIFTS) {
    const t = paintCycle(
      time * (0.67 + 0.31 * paintCycle(tx * 0.004)) + at * 0.44,
    );
    const r = ventImpulse(t, 0, 0.45, 1) * 2.33;
    const px = x + (tx - x) * t;
    const py = y + (ty - y) * t - 4 * h * t * (1 - t);
    fleck(
      points,
      at,
      px,
      py,
      (tx - x) * r * 0.026,
      (ty - y + 4 * h * (2 * t - 1)) * r * 0.026,
      r,
      lane,
    );
    at++;
  }
}

/** @hot */
function jets(points: Float32Array, age: number, lane: number) {
  for (let j = 0; j < LOBS; j++) {
    const q = paintCycle(j * 0.619 + 0.46);
    const u = ease.linear((age - 0.021 * j) / (0.99 + 0.45 * q));
    const range = (j % 4 === 0 ? -1 : 1) * (126 + q * 149);
    const rise = 87 + q * 124;
    const drop = 75 + 50 * paintCycle(j * 0.42);
    const x = 329 + range * u;
    const y = 225 + drop * u - 4 * rise * u * (1 - u);
    const r = ventImpulse(u, 0, 0.25, 1) * (3.3 - 0.9 * q);
    const vy = drop - 4 * rise * (1 - 2 * u);
    fleck(
      points,
      j + DRIFTS.length,
      x,
      y,
      range * r * 0.015,
      vy * r * 0.015,
      r,
      lane,
    );
  }
}

/** @hot */
function tributaries(points: Float32Array, time: number, lane: number) {
  let i = RUNOFF;
  for (const path of LAVA) {
    for (let k = 0; k < RUNS; k++) {
      const t = paintCycle(time * 0.55 + k / RUNS + path[0][0]);
      const step = 5 * t;
      const index = Math.floor(step);
      const a = path[index];
      const b = path[index + 1];
      if (!a || !b) continue;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const x = a[0] + (step - index) * dx;
      const y = a[1] + (step - index) * dy;
      const r =
        ventImpulse(t, 0, 0.43, 1) * 1.94 * ease.linear((lane - y - 3) / 13);
      fleck(points, i, x, y, dx * 0.32 * r, dy * 0.32 * r, r, lane);
      i++;
    }
  }
}

/** The two pipe runs and final chord feed a double eruption. */
export class VolcanoOpera {
  private readonly organ;
  private readonly orchestra;
  private readonly steam;
  private readonly burst;
  private readonly jets;

  constructor(view: Container, art: PaintSource) {
    this.burst = new LavaArcs(art, FLARE.length, 326, 213);
    this.organ = new VolcanoOrgan(art);
    this.orchestra = new MountainOrchestra(art);
    this.steam = new VentSteam(art, 'opera');
    this.jets = flecks(art, 'eruption', RUNOFF + LAVA.length * RUNS, COLOURS);
    view.addChild(
      this.steam.mesh,
      this.orchestra.drapes,
      this.orchestra.players,
      this.organ.pipes,
      this.organ.keys,
      this.burst.mesh,
      this.jets,
    );
  }

  /** @hot */
  frame(time: number, lane: number) {
    const t = paintCycle(time / 7.18) * 7.18;
    const age = t < 3.91 ? t - 1.54 : t - 4.46;
    this.organ.frame(t, lane);
    this.orchestra.frame(time, t, age, lane);
    this.steam.frame(time, age);
    this.burst.mesh.visible = age > 0 && age < 1.95;
    if (this.burst.mesh.visible) {
      let j = 0;
      for (const arc of FLARE) {
        this.burst.throw(
          j,
          age - 0.078 * j,
          311 + j * 12,
          229,
          arc,
          t < 3.91 ? 0.86 : 1,
          lane,
        );
        j++;
      }
    }
    const coals = this.jets.geometry.positions;
    sparks(coals, time, lane);
    jets(coals, age, lane);
    tributaries(coals, time, lane);
  }
}
