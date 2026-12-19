import { QuarantinedToe } from './spacing';
import type { Container, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintCycle, paintGrid, type PaintSource } from '../paint-grid';
import { cutPanels, fleck, flecks, ventImpulse } from '../vents/marks';
import { StitchedPanel } from './rigging';
import type { VenueImpact } from './response';

const LAP = 6.54;
const HIT = 2.08;
const TAG = [
  [859, 876, 481],
  [855, 880, 488],
  [850, 886, 500],
  [836, 901, 517],
  [838, 903, 608],
  [850, 889, 624],
] as const;

const BOXES = [
  [611, 431, 746, 565],
  [512, 445, 598, 536],
  [435, 415, 513, 506],
  [540, 365, 647, 440],
  [454, 301, 539, 396],
  [975, 330, 1112, 470],
  [1152, 263, 1289, 388],
  [311, 545, 431, 628],
] as const;
const CHIPS = 6;

function brass(view: Container, art: PaintSource) {
  const tag = view.addChild(
    paintGrid(art.picture, 'tag', 1, TAG.length - 1, 1, 1),
  );
  const uv = tag.geometry.uvs;
  let j = 0;
  for (const [lo, hi, y] of TAG) {
    uv[j++] = lo / art.width;
    uv[j++] = y / art.height;
    uv[j++] = hi / art.width;
    uv[j++] = y / art.height;
  }
  return tag;
}

/** Each bead follows the short arc between the tag and the chain draped on the toe.
 * @hot
 */
function links(p: Float32Array, cx: number, cy: number) {
  for (let i = 0; i < 8; i++) {
    const a = i / 7;
    const x = 837 + (cx - 837) * a;
    const y = 477 + (cy - 477) * a + 20 * a * (1 - a);
    const j = i * 8;
    for (let k = 0; k < 4; k++) {
      p[j + k * 2] = x - 3 + (k % 2) * 6;
      p[j + k * 2 + 1] = y - 3 + (k >> 1) * 6;
    }
  }
}

/** @hot */
function swing(
  p: Float32Array,
  x: number,
  y: number,
  angle: number,
  scale: number,
) {
  let at = 0;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (const [lo, hi, z] of TAG) {
    const v = z - 501;
    const left = (lo - 865) * scale;
    const right = (hi - 865) * scale;
    p[at++] = x + left * c - v * s;
    p[at++] = y + left * s + v * c;
    p[at++] = x + right * c - v * s;
    p[at++] = y + right * s + v * c;
  }
}

/** @hot */
function drawer(
  p: Float32Array,
  at: number,
  box: (typeof BOXES)[number],
  t: number,
  force: number,
) {
  const [x, y, r, b] = box;
  const jump = Math.min(
    1.24,
    force +
      ventImpulse(t, -0.06, 0.09, 0.31) -
      0.32 * ventImpulse(t, 0.31, 0.46, 0.76),
  );
  for (let row = 0; row <= 6; row++) {
    const v = row / 6;
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      const pull = jump * Math.min(1, 5 * u, 5 * (1 - u), 4 * v, 4 * (1 - v));
      p[at++] = x + (r - x) * (u - 0.066 * pull);
      p[at++] = y + (b - y) * (v - 0.055 * pull);
    }
  }
  return at;
}

/** @hot */
function chips(p: Float32Array, j: number, t: number, lane: number) {
  const box = BOXES[j];
  if (!box) return;
  for (let k = 0; k < CHIPS; k++) {
    const u = ease.linear((t - k * 0.023) / (0.51 + k * 0.021));
    const x = box[0] + (box[2] - box[0]) * (0.11 + 0.125 * k);
    const y = box[3] - 12;
    const size = (2.1 + ((k * 3) % 4)) * Math.min(1, u * 8, 4 - 4 * u);
    const run = (6 * k - 33) * u;
    fleck(
      p,
      j * CHIPS + k,
      x + run,
      y - 75 * u + 141 * u * u,
      -size * 0.7,
      size * (5 * u - 1),
      size,
      lane,
    );
  }
}

/** Death hasn't stopped the toe testing the temperature of the glacier. */
export class ToeTagAlps {
  private readonly toe;
  private readonly drawer;
  private readonly ice;
  private readonly car;
  private readonly other;
  private readonly tag;
  private readonly shadow;
  private readonly chain;

  constructor(view: Container, art: PaintSource, parts?: Texture) {
    this.drawer = view.addChild(cutPanels(art, 'folds', 8, 6, BOXES));
    this.ice = view.addChild(
      flecks(art, 'spray', CHIPS * BOXES.length, [
        [744, 394],
        [716, 427],
        [749, 414],
      ]),
    );
    this.car = new StitchedPanel(
      view,
      art,
      'tag',
      [687, 215, 836, 320],
      10,
      9,
      [[763, 278, 68, 43, 0.29, 763, 254]],
    );
    this.other = new StitchedPanel(
      view,
      art,
      'tag',
      [835, 167, 976, 263],
      10,
      9,
      [[901, 220, 66, 42, 0.29, 901, 200]],
    );
    this.toe = new QuarantinedToe(view, art, parts);
    // Continue the label slot and steel pull behind the hanging tag.
    const face = view.addChild(
      cutPanels(art, 'tag', 1, 1, [[832.6, 479, 768, 629]]),
    );
    face.geometry.positions.set([833, 479, 922, 479, 833, 629, 922, 629]);
    this.shadow = brass(view, art);
    this.shadow.tint = 0x182950;
    this.shadow.alpha = 0.56;
    this.tag = brass(view, art);
    const beads = Array.from(
      { length: 8 },
      () => [835, 476, 841, 482] as const,
    );
    this.chain = view.addChild(cutPanels(art, 'tag', 1, 1, beads));
  }

  /** @hot */
  frame(time: number, lane: number, damage: VenueImpact) {
    const t = paintCycle(time / LAP) * LAP;
    this.cable(time);
    const curl =
      ventImpulse(t, 1.14, 1.78, HIT) + 0.61 * ventImpulse(t, 3.21, 3.76, 4.09);
    const arch = damage.blend(curl, 0.35 + 0.57 * damage.hit);
    const impact =
      ventImpulse(t, HIT, 2.17, 2.61) + 0.61 * ventImpulse(t, 4.09, 4.17, 4.46);
    this.toe.frame(time, t, arch, impact, damage);
    this.hang(time, t, arch, impact, damage);
    this.knock(t, lane, damage);
  }

  /** @hot */
  private knock(t: number, lane: number, damage: VenueImpact) {
    this.ice.visible = damage.hold > 0 || (t > HIT && t < HIT + 2.1);
    let at = 0;
    for (let j = 0; j < BOXES.length; j++) {
      const box = BOXES[j];
      if (!box) continue;
      const age =
        damage.hold > 0
          ? damage.burst(j % 3, 3) - 0.062 * j
          : t - HIT - 0.148 * j;
      const force = 0.48 * damage.hold * (0.46 + damage.weight);
      at = drawer(this.drawer.geometry.positions, at, box, age, force);
      if (this.ice.visible) chips(this.ice.geometry.positions, j, age, lane);
    }
  }

  /** @hot */
  private cable(time: number) {
    const run = 14 * Math.sin(time * 1.12);
    this.car.reset();
    this.car.pose(0, run, -0.48 * run, 0.18 * Math.cos(time * 3.71));
    const returnRun = 15 * Math.sin(time * 0.92 + 1.14);
    this.other.reset();
    this.other.pose(
      0,
      returnRun,
      -0.39 * returnRun,
      -0.18 * Math.cos(time * 3.31),
    );
  }

  /** @hot */
  private hang(
    time: number,
    t: number,
    arch: number,
    impact: number,
    damage: VenueImpact,
  ) {
    const shake =
      Math.sin(7.34 * (t - HIT)) * ventImpulse(t, 1.88, 2.26, 4.16) +
      0.67 * Math.sin(7.34 * (t - 4.09)) * ventImpulse(t, 4.04, 4.23, 6.13);
    const hook = -0.66 - 0.26 * damage.weight + 0.32 * damage.sway;
    const angle = damage.blend(
      0.056 * Math.sin(2.91 * time) - 0.27 * arch + 0.41 * shake,
      hook,
    );
    const x = 865 + 6 * shake - 3 * arch;
    const y = 501 - 9 * arch - 3.6 * impact;
    const width = 0.95 - 0.17 * shake;
    swing(
      this.shadow.geometry.positions,
      x + 15 + 6 * shake,
      y + 1,
      angle,
      width,
    );
    swing(this.tag.geometry.positions, x, y, angle, width);
    links(this.chain.geometry.positions, x, y);
  }
}
