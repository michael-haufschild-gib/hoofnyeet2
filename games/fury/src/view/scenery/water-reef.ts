import { ease } from '../../../../../packages/core/src/index';
import { paintGrid, type PaintSource } from './paint-grid';

const RIPPLES = 36;
const WAVES = 7;

// Pennants trail right of their pins in the painting. Include a stationary
// collar of clear water past each tip so no old thread shows underneath.
const PINS = [
  [1228, 304, 83, -17],
  [941, 351, 74, -20],
  [1286, 371, 75, -10],
  [810, 446, 66, -10],
] as const;
const FOLDS = 10;
const ROWS = 4;

function surface(art: PaintSource) {
  const mesh = paintGrid(art.picture, 'swell', RIPPLES, WAVES, 1, 1);
  const uvs = mesh.geometry.uvs;
  let i = 0;
  for (let j = 0; j <= WAVES; j++) {
    for (let k = 0; k <= RIPPLES; k++) {
      uvs[i++] = (54 + (1260 * k) / RIPPLES) / art.width;
      uvs[i++] = (186 * j) / (WAVES * art.height);
    }
  }
  return mesh;
}

function flags(art: PaintSource) {
  const mesh = paintGrid(art.picture, 'pennants', FOLDS, ROWS, PINS.length, 1);
  const uvs = mesh.geometry.uvs;
  let i = 0;
  for (const [x, y, width, rise] of PINS) {
    for (let j = 0; j <= ROWS; j++) {
      for (let k = 0; k <= FOLDS; k++) {
        uvs[i++] = (x + (width * k) / FOLDS) / art.width;
        uvs[i++] = (y + (rise * k) / FOLDS + (j - 2) * 11) / art.height;
      }
    }
  }
  return mesh;
}

/** The water's slow drift, shared by the rising air and the submerged cloth.
 * @hot
 */
export function reefDrift(time: number, x: number) {
  return Math.sin(time * 1.19 - x * 0.014);
}

/** Two crossing swells under the sun and four pennants tethered in their current. */
export class ReefCurrent {
  readonly patches;
  readonly flags;

  constructor(art: PaintSource) {
    this.patches = surface(art);
    this.flags = flags(art);
  }

  /** @hot */
  frame(time: number, lane: number) {
    this.roll(time, lane);
    const { positions, uvs } = this.flags.geometry;
    let i = 0;
    for (const pin of PINS) {
      const drift = reefDrift(time, pin[0]);
      const wet = ease.smoothstep((lane - pin[1] - 23) / 24);
      for (let row = 0; row <= ROWS; row++) {
        const taut = wet * (1 - (row - 2) * (row - 2) * 0.25);
        for (let col = 0; col <= FOLDS; col++) {
          const t = col / FOLDS;
          const weight = taut * Math.min(1, t * 1.6, 8 * (1 - t));
          const phase = 4.6 * time - 7.5 * t + 1.4 * drift + pin[0];
          const lift = Math.sin(phase) * 4 + Math.sin(phase * 2) * 1.3;
          positions[i] = (uvs[i] ?? 0) * 1368 + weight * Math.cos(phase) * 2;
          i++;
          positions[i] = (uvs[i] ?? 0) * 912 + weight * (lift + 3.2 * drift);
          i++;
        }
      }
    }
  }

  /** Sunlit crests orbit with the wave. A slower cross swell shears their reflections.
   * @hot
   */
  private roll(time: number, lane: number) {
    const { positions, uvs } = this.patches.geometry;
    let i = 0;
    for (let j = 0; j <= WAVES; j++) {
      const y = (uvs[i + 1] ?? 0) * 912;
      const strength =
        Math.sin((j * Math.PI) / WAVES) * ease.linear((lane - y - 8) / 30);
      for (let k = 0; k <= RIPPLES; k++) {
        const a = strength * Math.min(k / 3, 1, (RIPPLES - k) / 3);
        const x = (uvs[i] ?? 0) * 1368;
        const p = x * 0.034 + y * 0.048 - time * 2.25;
        const q = x * 0.019 - y * 0.023 + time * 1.4;
        positions[i++] = x + a * (3.8 * Math.cos(p) + 3.1 * Math.cos(q));
        positions[i++] = y + a * (3.2 * Math.sin(p) + 1.7 * Math.sin(q));
      }
    }
  }
}
