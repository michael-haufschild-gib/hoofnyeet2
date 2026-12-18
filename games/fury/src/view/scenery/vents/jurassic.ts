import type { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintCycle, type PaintSource } from '../paint-grid';
import { fleck, flecks, ventImpulse } from './marks';
import { BoarMuzzle } from './snout';
import { LavaArcs } from './spurt';
import { VentSteam } from './steam';

const NEAR = [-91, 96, 39, 0.56, 0.28, 6.3] as const;
const FAR = [-159, 98, 51, 0.66, 0.19, 5.5] as const;
const FALLS = [
  [202, 357, 220, 426, 15],
  [523, 401, 510, 451, 8],
  [623, 397, 610, 457, 9],
  [663, 391, 649, 466, 13],
  [1320, 367, 1335, 419, 9],
] as const;
const THREADS = 7;
const TRICKLE = 8;
const COALS = 14;
const HOT = [
  [921, 444],
  [877, 416],
  [913, 355],
  [854, 347],
] as const;

/** Spray fans a little wider as the falling water accelerates.
 * @hot
 */
function falls(points: Float32Array, time: number, lane: number) {
  let index = 0;
  for (const [x0, y0, x1, y1, width] of FALLS) {
    const drop = y1 - y0;
    for (let k = 0; k < THREADS; k++) {
      const seed = paintCycle(k * 0.68 + x0 * 0.005);
      const t = paintCycle(time * (1.2 + 0.56 * seed) + k * 0.57 + x0 * 0.4);
      const u = t * (0.27 + 0.73 * t);
      const dx = x1 - x0;
      const x =
        x0 + dx * ease.outQuad(t) * 0.79 + dx * u * 0.21 + width * (seed - 0.5);
      const y = y0 + drop * u;
      const fade = ease.linear((lane - y - 6) / 18);
      const r =
        width * (0.06 + 0.084 * seed) * fade * ventImpulse(t, 0, 0.75, 1);
      const arc = dx * (1.6 - 1.13 * t);
      fleck(points, index, x, y, arc * r * 0.135, (4 + 11 * t) * r, r, lane);
      index++;
    }
  }
}

/** When the nose draws breath, the lava trails pull back into the nostrils.
 * @hot
 */
function ooze(
  points: Float32Array,
  vents: Float32Array,
  time: number,
  age: number,
  lane: number,
) {
  const wait = 1 - 0.86 * ventImpulse(age, -0.83, -0.14, 0.042);
  for (let i = 0; i < TRICKLE; i++) {
    const source = i % 2 === 0 ? 0 : 2;
    const t = paintCycle(time * 1.95 + i * 0.377);
    const x0 = vents[source] ?? 0;
    const y0 = vents[source + 1] ?? 0;
    const y = y0 + (444 - y0) * t * t * wait;
    const x = x0 + (source === 0 ? -5 : 11) * t + Math.sin(time * 6 + i) * 2.2;
    const r = (1.4 + i * 0.21) * ventImpulse(t, 0, 0.41, 1);
    fleck(points, i, x, y, r * 0.46, (1.5 + 3 * t * wait) * r, r, lane);
  }
}

/** A sneeze launches hot rock out over the rim. The smallest flecks go farthest.
 * @hot
 */
function sneeze(
  points: Float32Array,
  vents: Float32Array,
  age: number,
  force: number,
  lane: number,
) {
  for (let j = 0; j < COALS; j++) {
    const seed = paintCycle(0.613 * j + 0.48);
    const outlet = j % 3 === 0 ? 0 : 2;
    const sx = vents[outlet] ?? 0;
    const sy = vents[outlet + 1] ?? 0;
    const t = ease.linear((age - j * 0.012) / (0.58 + seed * 0.34));
    const spread = force * (37 + seed * 128) * (j % 5 === 0 ? 0.7 : -1);
    const height = force * (22 + seed * 40);
    const end = Math.min(lane - 7, 448 + 13 * seed);
    const x = sx + spread * t;
    const y = sy + (end - sy) * t - 4 * height * t * (1 - t);
    const r = (6.5 - 3.9 * seed) * ventImpulse(t, 0, 0.26, 1);
    const vy = end - sy + 4 * height * (2 * t - 1);
    fleck(
      points,
      TRICKLE + j,
      x,
      y,
      spread * 0.022 * r,
      vy * 0.022 * r,
      r,
      lane,
    );
  }
}

/** A double snort disturbs the plumes and throws lava into the valley. */
export class JurassicCrater {
  private readonly boar;
  private readonly steam;
  private readonly burst;
  private readonly drops;
  private readonly magma;

  constructor(view: Container, art: PaintSource) {
    this.burst = new LavaArcs(art, 2, 919, 431);
    this.boar = new BoarMuzzle(art);
    this.steam = new VentSteam(art, 'jurassic');
    this.drops = flecks(art, 'falls', FALLS.length * THREADS, [
      [624, 398],
      [661, 401],
      [214, 373],
    ]);
    this.magma = flecks(art, 'lava', TRICKLE + COALS, HOT);
    view.addChild(
      this.steam.mesh,
      this.boar.ears,
      this.boar.snout,
      this.boar.eyelid,
      this.drops,
      this.burst.mesh,
      this.magma,
    );
  }

  /** @hot */
  frame(time: number, lane: number) {
    const t = paintCycle(time / 7.61) * 7.61;
    const first = t < 3.76;
    const age = first ? t - 1.54 : t - 4.92;
    const force = first ? 0.82 : 1.18;
    this.steam.frame(time, age);
    this.boar.frame(time, age, force);
    falls(this.drops.geometry.positions, time, lane);
    const v = this.boar.vents;
    this.burst.mesh.visible = age > 0 && age < 1;
    if (this.burst.mesh.visible) {
      this.burst.throw(0, age, v[2] ?? 0, v[3] ?? 0, NEAR, force, lane);
      this.burst.throw(1, age - 0.074, v[0] ?? 0, v[1] ?? 0, FAR, force, lane);
    }
    const lava = this.magma.geometry.positions;
    ooze(lava, this.boar.vents, time, age, lane);
    sneeze(lava, this.boar.vents, age, force, lane);
  }
}
