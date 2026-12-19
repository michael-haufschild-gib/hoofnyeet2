import type { VenueImpact } from './response';
import type { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintCycle, paintGrid, type PaintSource } from '../paint-grid';
import { cutPanels, fleck, flecks, ventImpulse } from '../vents/marks';
import { StitchedPanel } from './rigging';

const LAP = 6.16;
const BITE = 3.63;
const SEEDS = 14;
const STEPS = [
  [0.91, 788, 237, 0],
  [1.53, 849, 291, 23],
  [2.16, 888, 371, 37],
  [2.65, 866, 442, 21],
  [3.28, 848, 552, 17],
] as const;
const DIV = 6;
const STRIDE = (DIV + 1) * (DIV + 1) * 2;
const ENAMEL = [853, 496, 10.1, 13.2, 0] as const;
const PUPIL = [834, 478, 1.79, 1.1, 0] as const;
const WHITE = [808, 497, 3.9, 5.9, 0] as const;
const SAMPLES = [
  [846, 447, 12.7, 10.8, 0.27],
  WHITE,
  WHITE,
  PUPIL,
  PUPIL,
  PUPIL,
  [870, 536, 13, 9, 0],
  ENAMEL,
  ENAMEL,
  ENAMEL,
  ENAMEL,
  ENAMEL,
] as const;

// The frosting below the arch hides the lower row of teeth at rest. Pick
// the enamel and the raspberry gum from the lit side of the same entrance.
function sweets(view: Container, art: PaintSource) {
  const mesh = view.addChild(
    paintGrid(art.picture, 'treat', DIV, DIV, SAMPLES.length, 1),
  );
  const uv = mesh.geometry.uvs;
  const local = new Float32Array(uv.length);
  let i = 0;
  for (const [x0, y0, rx, ry, pinch] of SAMPLES) {
    for (let row = -3; row <= 3; row++) {
      const y = row / 3;
      for (let col = -3; col <= 3; col++) {
        const x = col / 3;
        const u = x * Math.sqrt(1 - 0.5 * y * y);
        const v = y * Math.sqrt(1 - 0.5 * x * x);
        local[i] = u;
        uv[i++] = (x0 + rx * u * (1 + pinch * v)) / art.width;
        local[i] = v;
        uv[i++] = (y0 + ry * v) / art.height;
      }
    }
  }
  return { p: mesh.geometry.positions, local };
}

/** @hot */
function ellipse(
  layer: ReturnType<typeof sweets>,
  cell: number,
  x: number,
  y: number,
  angle: number,
  w: number,
  h: number,
) {
  const { p, local } = layer;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const start = cell * STRIDE;
  for (let j = start; j < start + STRIDE; j += 2) {
    const a = local[j] ?? 0;
    const b = local[j + 1] ?? 0;
    p[j] = x + w * (a * c - b * s);
    p[j + 1] = y + h * (a * s + b * c);
  }
}

/** @hot */
function toothMark(
  p: Float32Array,
  ambient: number,
  lane: number,
  impact: VenueImpact,
) {
  for (let j = 0; j < SEEDS; j++) {
    const age = impact.hold > 0 ? impact.burst(j % 3, 3) : ambient;
    const t = ease.linear((age - 0.009 * j) / (0.51 + j * 0.022));
    const dir = j % 2 === 0 ? 1 : -1;
    const speed = dir * (66 + ((j * 19) % 82)) * (1 + 0.38 * impact.weight);
    const x = 847 + speed * (2 - t) * t;
    const y = 544 + 48 * t - 4 * t * (1 - t) * (24 + ((j * 41) % 98));
    const size =
      (2 + (j % 4)) * ease.smoothstep(8 * t) * ease.smoothstep(5 - 5 * t);
    fleck(p, j, x, y, dir * size * 1.5, size * (9 * t - 4), size, lane);
  }
}

/** A loosened strawberry skips down the frosting into the chapel's bite. */
export class IcingChapel {
  private readonly veil;
  private readonly west;
  private readonly east;
  private readonly gate;
  private readonly candy;
  private readonly seeds;

  constructor(view: Container, art: PaintSource) {
    this.veil = new StitchedPanel(
      view,
      art,
      'ribbon',
      [649, 25, 1059, 385],
      23,
      23,
      [
        [791, 133, 83, 94, 0.4, 786, 197],
        [822, 203, 69, 102, 0.32, 791, 145],
        [876, 276, 101, 81, 0.19, 828, 207],
        [934, 316, 113, 68, 0.33, 894, 284],
      ],
    );
    this.west = new StitchedPanel(
      view,
      art,
      'ribbon',
      [509, 348, 655, 506],
      11,
      10,
      [[587, 435, 70, 74, 0.22, 604, 493]],
    );
    this.east = new StitchedPanel(
      view,
      art,
      'ribbon',
      [919, 372, 1080, 560],
      11,
      10,
      [[992, 472, 68, 91, 0.14, 994, 540]],
    );
    this.gate = view.addChild(
      cutPanels(art, 'molars', 20, 17, [[746, 404, 950, 603]]),
    );
    this.candy = sweets(view, art);
    this.seeds = view.addChild(
      flecks(art, 'crumbs', SEEDS, [
        [846, 450],
        [603, 456],
        [841, 446],
        [832, 522],
      ]),
    );
  }

  /** @hot */
  frame(time: number, lane: number, impact: VenueImpact) {
    const t = paintCycle(time / LAP) * LAP;
    const bite =
      ventImpulse(t, BITE - 0.19, BITE, BITE + 0.58) +
      0.73 * ventImpulse(t, 4.21, 4.37, 4.76);
    const chomp = impact.blend(
      bite,
      0.32 + 0.09 * impact.weight + 0.59 * impact.hit,
    );
    const rise = impact.blend(
      ventImpulse(t, 2.39, 3.27, 3.54),
      0.18 * impact.weight,
    );
    this.cloth(time, t);
    this.gums(chomp, rise);
    this.fruit(t, chomp, impact);
    this.seeds.visible = impact.hold > 0 || (t > BITE && t < BITE + 1.1);
    if (this.seeds.visible)
      toothMark(this.seeds.geometry.positions, t - BITE, lane, impact);
  }

  /** @hot */
  private cloth(time: number, t: number) {
    const recoil = ventImpulse(t, 3.61, 3.79, 4.36);
    const wind = ventImpulse(t, 0.05, 0.69, 1.7) - 0.42 * recoil;
    this.veil.reset();
    this.veil.pose(0, 1.4 * Math.sin(time * 2), 0, 0.118 * wind);
    for (let i = 1; i < 4; i++) {
      const gust = ventImpulse(t - 0.134 * i, 0.1, 0.72, 1.51);
      const phase = 4.35 * time - i * 1.23;
      this.veil.pose(
        i,
        i * (1.8 * Math.cos(phase) + 4.25 * gust),
        i * (3.2 * Math.sin(phase) - 6.4 * gust + 2.5 * recoil),
        -0.038 * gust + 0.031 * Math.sin(phase - 0.6),
      );
    }
    this.west.reset();
    this.west.pose(
      0,
      2.3 * Math.sin(time * 4.5),
      0,
      0.21 * wind - 0.09 * recoil,
    );
    this.east.reset();
    this.east.pose(
      0,
      3.4 * Math.sin(time * 4.5 - 2),
      1.2 * wind,
      0.15 * wind + 0.135 * recoil,
    );
  }

  /** Stretch the icing above the teeth. Most compression belongs in the dark opening below.
   * @hot
   */
  private gums(chomp: number, rise: number) {
    const { positions: p, uvs } = this.gate.geometry;
    for (let j = 0; j < p.length; j += 2) {
      const x = (uvs[j] ?? 0) * 1368;
      const y = (uvs[j + 1] ?? 0) * 912;
      const width = ease.smoothstep((97 - Math.abs(x - 849)) / 56);
      const amount =
        Math.max(0, Math.min(1, (y - 416) / 67, (585 - y) / 77)) * width;
      const pull = chomp * amount;
      p[j] = x + (849 - x) * 0.15 * pull;
      p[j + 1] = y + 41 * pull - 6 * amount * rise;
    }
    const show = chomp + 0.31 * rise;
    ellipse(this.candy, 6, 849, 584 - 14 * show, 0, 43 * show, 12 * show);
    for (let i = 0; i < 5; i++) {
      const x = i - 2;
      ellipse(
        this.candy,
        i + 7,
        849 + x * 16,
        583 - (27 - x * x) * show,
        0.14 * x,
        8.8 * show,
        13.5 * show,
      );
    }
  }

  /** @hot */
  private fruit(t: number, chomp: number, impact: VenueImpact) {
    let past: (typeof STEPS)[number] = STEPS[0];
    let x = 788;
    let y = 237;
    let squash = 0;
    for (const landing of STEPS) {
      if (landing[0] > past[0] && t >= past[0]) {
        const u = ease.linear((t - past[0]) / (landing[0] - past[0]));
        x = past[1] + (landing[1] - past[1]) * u;
        y = past[2] + (landing[2] - past[2]) * u - 4 * u * (1 - u) * landing[3];
        squash += ventImpulse(t - landing[0], -0.06, 0.013, 0.116);
      }
      past = landing;
    }
    const whole =
      ease.smoothstep((t - 0.65) / 0.54) *
      ease.smoothstep((BITE + 0.09 - t) / 0.13);
    const size = impact.blend(whole, 1.12 + 0.15 * impact.weight);
    const crush = Math.min(
      0.97,
      0.96 * chomp + 0.28 * squash * (1 - impact.hold),
    );
    x = impact.blend(x, 849 + 13 * impact.sway);
    y = impact.blend(y, 552 - 4 * impact.hit);
    const turn = Math.sin((6 * Math.PI * t) / LAP) + 0.76 * impact.sway;
    const spin = impact.blend((t - 0.93) * 4.5, turn * 0.28);
    const w = (17 + size * 5) * size * (1 + 0.62 * crush);
    const h = 20 * size * (1 - crush);
    y -= 3 * chomp;
    ellipse(this.candy, 0, x, y, spin, w, h);
    this.scream(x, y, w, h, turn);
  }

  /** @hot */
  private scream(x: number, y: number, w: number, h: number, turn: number) {
    const look = 0.18 * turn;
    for (let i = 0; i < 2; i++) {
      const dir = i === 0 ? -1 : 1;
      const cx = x + w * (0.31 * dir + look);
      const cy = y + h * (-0.22 + 0.48 * look * dir);
      ellipse(this.candy, 1 + i, cx, cy, 0, 0.305 * w, 0.419 * h);
      ellipse(
        this.candy,
        3 + i,
        cx + w * (0.41 * look - 0.072 * dir),
        cy + 0.14 * h,
        0,
        0.127 * w,
        0.182 * h,
      );
    }
    ellipse(
      this.candy,
      5,
      x + 0.72 * w * look,
      y + 0.5 * h,
      0,
      0.24 * w,
      0.225 * h,
    );
  }
}
