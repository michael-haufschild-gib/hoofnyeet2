import { ease } from '../../../../../../packages/core/src/index';
import { paintGrid, type PaintSource } from '../paint-grid';
import { fleck, flecks, ventImpulse } from './marks';
import { FINAL_CRUNCH, OVEN_GATES } from './ovens';

const [LARGE, LEFT, RIGHT] = OVEN_GATES;
const FROM_STACK = [620, 294, 294, 0] as const;

/** The pressure peak in the mint chimney. */
export const MINT_POP = 0.58;
const TOSSES = [
  [MINT_POP, FROM_STACK, LARGE, 154],
  [1.82, LARGE, LEFT, 133],
  [2.92, LEFT, RIGHT, 178],
  [4.36, RIGHT, [LARGE[0], LARGE[1], LARGE[2], FINAL_CRUNCH], 141],
] as const;

const SIDE = 6;
const CRUMBS = 15;

// The round green boiled sweet, minus its stick, is already painted at the
// left of the factory. A disk keeps the peach sky out of the turning edges.
function candyDisk(art: PaintSource) {
  const mesh = paintGrid(art.picture, 'peppermint', SIDE, SIDE, 1, 1);
  const uv = mesh.geometry.uvs;
  let at = 0;
  for (let row = -3; row <= 3; row++) {
    const y = row / 3;
    for (let col = -3; col <= 3; col++) {
      const x = col / 3;
      uv[at++] = (464.8 + 22 * x * Math.sqrt(1 - y * y * 0.5)) / art.width;
      uv[at++] = (550.8 + 22.6 * y * Math.sqrt(1 - x * x * 0.5)) / art.height;
    }
  }
  return mesh;
}

/** @hot */
function fragments(points: Float32Array, time: number, lane: number) {
  for (let i = 0; i < CRUMBS; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const seed = ((i * 17) % 13) / 13;
    const u = ease.linear((time - i * 0.004) / (0.45 + 0.44 * seed));
    const height = 37 + 54 * seed;
    const run = sign * (54 + ((i * 41) % 81));
    const stop = 1 - ease.inQuad(1 - u);
    const x = LARGE[0] + run * stop;
    const y = 548 + 51 * u - height * 4 * u * (1 - u);
    const r =
      (3 + seed * 2.6) * ease.smoothstep(u * 10) * ease.smoothstep(3 - 3 * u);
    fleck(points, i, x, y, sign * r, r * (3 * u - 1), r, lane);
  }
}

/** Follow the moving mouth into the oven while the teeth close on the mint.
 * @hot
 */
function toss(
  points: Float32Array,
  shadow: Float32Array,
  uv: Float32Array,
  time: number,
  leg: (typeof TOSSES)[number],
  lane: number,
) {
  const [start, from, to, h] = leg;
  const u = ease.linear((time - start) / (to[3] - start));
  const squash = ventImpulse(time - to[3], -0.015, 0.14, 0.34);
  const depth = 1 - 0.22 * ventImpulse(time - to[3], -0.12, 0.115, 0.35);
  const size =
    19.6 * depth * ease.smoothstep((FINAL_CRUNCH + 0.15 - time) / 0.148);
  const width = size * (1 + 0.23 * squash);
  const height = size * (1 - 0.72 * squash);
  const x = from[0] + (to[0] - from[0]) * u;
  const a = (from[1] + from[2]) * 0.5;
  const b = (to[1] + to[2]) * 0.5;
  const y =
    a + (b - a) * u - 4 * h * u * (1 - u) + (to[2] - to[1]) * 0.235 * squash;
  const angle = (x - FROM_STACK[0]) * 0.022;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const lip = start === MINT_POP && u < 0.2 ? 275 : lane;
  for (let at = 0; at < points.length; at += 2) {
    const dx = ((uv[at] ?? 0) * 1536 - 464.8) / 22;
    const dy = ((uv[at + 1] ?? 0) * 1024 - 550.8) / 22.6;
    const px = x + width * (dx * c - dy * s);
    const py = y + height * (dx * s + dy * c);
    points[at] = px;
    points[at + 1] = Math.min(lip, py);
    shadow[at] = px + size * 0.14;
    shadow[at + 1] = Math.min(lip, py + size * 0.18);
  }
}

/** One sweet shoots out, gets spat between all three ovens and goes to pieces. */
export class Peppermint {
  readonly sweet;
  readonly shadow;
  readonly crumbs;

  constructor(art: PaintSource) {
    this.sweet = candyDisk(art);
    this.shadow = paintGrid(art.picture, 'mint-shadow', SIDE, SIDE, 1, 0.45);
    this.shadow.tint = 0x572045;
    this.shadow.geometry.uvs.set(this.sweet.geometry.uvs);
    this.crumbs = flecks(art, 'crumbs', CRUMBS, [
      [455, 541],
      [704, 502],
      [688, 557],
      [470, 553],
    ]);
  }

  /** @hot */
  frame(t: number, lane: number) {
    const room = lane > 610;
    this.sweet.visible = room && t >= MINT_POP && t < FINAL_CRUNCH + 0.15;
    this.shadow.visible = this.sweet.visible;
    if (this.sweet.visible) {
      let leg: (typeof TOSSES)[number] = TOSSES[0];
      for (const arc of TOSSES) if (t >= arc[0]) leg = arc;
      const { positions, uvs } = this.sweet.geometry;
      toss(positions, this.shadow.geometry.positions, uvs, t, leg, lane);
    }
    const age = t - FINAL_CRUNCH - 0.112;
    this.crumbs.visible = room && age >= 0 && age < 1;
    if (this.crumbs.visible)
      fragments(this.crumbs.geometry.positions, age, lane);
  }
}
