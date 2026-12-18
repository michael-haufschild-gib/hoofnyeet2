import { paintGrid, type PaintSource } from '../paint-grid';
import { ventImpulse } from './marks';

// Center, half width, upper end, speaking lip, seat. Follow the two pointed
// arches separately so that travel stops short of the gold fretwork.
const RANKS = [
  [342, 5, 428, 481, 503],
  [353, 6, 412, 478, 500],
  [365, 6.5, 400, 475, 495],
  [380, 8, 381, 471, 489],
  [393, 6, 400, 476, 495],
  [404, 5, 415, 478, 498],
  [413, 4, 426, 482, 501],
  [421, 3.5, 439, 486, 504],
  [329, 5, 306, 364, 388],
  [340, 5.5, 291, 361, 382],
  [353, 6.5, 275, 354, 373],
  [367, 7, 250, 349, 362],
  [380, 6, 275, 354, 366],
  [390, 5, 295, 363, 379],
  [398, 3.5, 310, 368, 382],
  [404, 3, 320, 372, 385],
] as const;
const PROFILE = [0, 0.62, 1, 1, 0] as const;

function bank(art: PaintSource) {
  const mesh = paintGrid(art.picture, 'pipes', 3, 4, RANKS.length, 1);
  const uv = mesh.geometry.uvs;
  let at = 0;
  for (const [x, r, top, lip, base] of RANKS) {
    for (const y of [top, top + (lip - top) * 0.56, lip - 9, lip + 4, base]) {
      for (const side of [-1, -0.79, 0.79, 1]) {
        uv[at++] = (x + r * side) / art.width;
        uv[at++] = y / art.height;
      }
    }
  }
  return mesh;
}

/** The first run climbs the ranks. The brass answers in reverse, followed by
 * a sustained chord which sets off a second eruption.
 * @hot
 */
function phrase(t: number, rank: number) {
  const up = t - rank * 1.31;
  const down = t - (1 - rank) * 1.16;
  const run = ventImpulse(up, 0.07, 0.23, 0.67);
  const answer = ventImpulse(down, 2.45, 2.66, 3.04);
  const chord = ventImpulse(t, 4.02 + rank * 0.19, 4.52, 5.21);
  return run + answer * 0.92 + chord;
}

/** @hot */
function piston(
  positions: Float32Array,
  uvs: Float32Array,
  i: number,
  travel: number,
) {
  for (const shift of PROFILE) {
    for (let k = 0; k <= 3; k++) {
      const rise = k > 0 && k < 3 ? shift * travel : 0;
      positions[i] = (uvs[i] ?? 0) * 1368;
      i++;
      positions[i] = (uvs[i] ?? 0) * 912 - rise;
      i++;
    }
  }
  return i;
}

const NOTES = 28;
function keyboard(art: PaintSource) {
  const mesh = paintGrid(art.picture, 'keyboard', NOTES, 3, 1, 1);
  const uv = mesh.geometry.uvs;
  let at = 0;
  for (let row = 0; row <= 3; row++) {
    for (let col = 0; col <= NOTES; col++) {
      const u = col / NOTES;
      const bend = 6 * (u - 0.32) * (u - 0.32);
      uv[at++] = (322 + u * 134 + row * 1.65) / art.width;
      uv[at++] = (519 + row * 10 + bend * 2) / art.height;
    }
  }
  return mesh;
}

/** Brass pipes telescope inside individual collars. The keyboard leads them. */
export class VolcanoOrgan {
  readonly pipes;
  readonly keys;

  constructor(art: PaintSource) {
    this.pipes = bank(art);
    this.keys = keyboard(art);
  }

  /** @hot */
  private play(t: number) {
    const { positions, uvs } = this.keys.geometry;
    for (let note = 0; note <= NOTES; note++) {
      const travel = phrase(t + 0.068, note / NOTES);
      for (let j = 0; j <= 3; j++) {
        const at = 2 * (note + j * (NOTES + 1));
        const free = note > 0 && note < NOTES && j > 0 && j < 3;
        positions[at] = (uvs[at] ?? 0) * 1368;
        positions[at + 1] = (uvs[at + 1] ?? 0) * 912 + (free ? 6 * travel : 0);
      }
    }
  }

  /** @hot */
  frame(t: number, lane: number) {
    const { positions, uvs } = this.pipes.geometry;
    let i = 0;
    let pitch = 0;
    for (const pipe of RANKS) {
      const rank = pitch / (RANKS.length - 1);
      const stroke = phrase(t, rank);
      const limit = Math.min(
        (pipe[3] - pipe[2]) * 0.41,
        3.1 * (pipe[4] - pipe[3] - 4),
      );
      i = piston(positions, uvs, i, lane > pipe[4] + 4 ? limit * stroke : 0);
      pitch++;
    }
    this.keys.visible = lane > 562;
    if (this.keys.visible) this.play(t);
  }
}
