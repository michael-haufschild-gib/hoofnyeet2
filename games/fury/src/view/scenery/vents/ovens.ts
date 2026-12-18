import { ease } from '../../../../../../packages/core/src/index';
import { paintGrid, type PaintSource } from '../paint-grid';
import { ventImpulse } from './marks';

// The edge of each arch and the floor of its landing.
const OVENS = [
  [648, 365, 948, 607],
  [510, 500, 650, 611],
  [949, 478, 1117, 611],
] as const;
const COLS = 18;
const ROWS = 4;
const HALF = (COLS + 1) * (ROWS + 1);
const SIZE = HALF * 2;

/** Centerline, upper teeth, oven floor and first catch. */
export const OVEN_GATES = [
  [797, 484, 577, 1.48],
  [580, 559, 598, 2.58],
  [1028, 552, 598, 4.02],
] as const;

/** Seconds from the beginning of the cycle until the candy returns. */
export const FINAL_CRUNCH = 5.13;

/** @hot */
function gnash(time: number, jaw: number) {
  const age = time - FINAL_CRUNCH;
  const catchAge = time - (OVEN_GATES[jaw]?.[3] ?? 0);
  const clap = 0.79 * ventImpulse(catchAge, -0.01, 0.145, 0.34);
  if (jaw !== 0) return clap + 0.36 * ventImpulse(age, 0.32, 0.46, 0.75);
  return (
    clap +
    ventImpulse(age, -0.06, 0.13, 0.49) +
    0.43 * ventImpulse(age, 0.53, 0.64, 0.87)
  );
}

/** Split each arch along the tips of the teeth. The jaw slides in front
 * of the oven, so even a full bite preserves the depth of the painted fire.
 */
function cut(
  uv: Float32Array,
  motion: Float32Array,
  art: PaintSource,
  index: number,
) {
  const frame = OVENS[index];
  const gate = OVEN_GATES[index];
  if (!frame || !gate) return;
  const [left, top, right, bottom] = frame;
  const [, roof, floor] = gate;
  const gap = floor - roof;
  for (let col = 0; col <= COLS; col++) {
    const u = col / COLS;
    const x = left + (right - left) * u;
    const side = Math.abs(2 * u - 1);
    const tooth =
      roof + gap * (0.045 + 0.53 * ease.smoothstep((side - 0.16) / 0.31));
    const chin =
      floor - gap * (0.062 + 0.297 * ease.smoothstep((side - 0.19) / 0.18));
    const cover = 1 - ease.smoothstep((side - 0.43) / 0.27);
    const reach = floor - gap * 0.178 - tooth;
    for (let row = 0; row <= ROWS; row++) {
      const v = row / ROWS;
      const at = index * SIZE + row * (COLS + 1) + col;
      const lower = at + HALF;
      uv[2 * at] = x / art.width;
      uv[2 * at + 1] = (top + v * (tooth - top)) / art.height;
      uv[2 * lower] = x / art.width;
      uv[2 * lower + 1] = (chin + v * (bottom - chin)) / art.height;
      motion[at] = cover * reach * Math.min(1, v * 1.62);
      motion[lower] = -cover * 0.17 * gap * (1 - v);
    }
  }
}

/** Three hungry ovens share one jaw rig, scaled to the gaps between the teeth. */
export class CandyOvens {
  readonly mesh;
  private readonly motion = new Float32Array(SIZE * OVENS.length);

  constructor(art: PaintSource) {
    this.mesh = paintGrid(
      art.picture,
      'candy-ovens',
      COLS,
      ROWS,
      OVENS.length * 2,
      1,
    );
    for (let i = 0; i < OVENS.length; i++)
      cut(this.mesh.geometry.uvs, this.motion, art, i);
  }

  /** @hot */
  frame(time: number, t: number, lane: number) {
    const { positions, uvs } = this.mesh.geometry;
    let at = 0;
    for (let i = 0; i < OVENS.length; i++) {
      const box = OVENS[i];
      if (!box) continue;
      const wet = ease.smoothstep((lane - box[3]) / 12);
      const idle = 0.037 * (1 + Math.sin(2.8 * time + 2 * i));
      const bite = wet * ease.linear(gnash(t, i) + idle);
      for (let n = 0; n < SIZE; n++) {
        positions[2 * at] = (uvs[2 * at] ?? 0) * 1536;
        positions[2 * at + 1] =
          (uvs[2 * at + 1] ?? 0) * 1024 + (this.motion[at] ?? 0) * bite;
        at++;
      }
    }
  }
}
