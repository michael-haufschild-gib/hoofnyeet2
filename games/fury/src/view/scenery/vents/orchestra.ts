import { ease } from '../../../../../../packages/core/src/index';
import type { PaintSource } from '../paint-grid';
import { cutPanels, ventImpulse } from './marks';

const BOXES = [
  [758, 381, 866, 532],
  [986, 358, 1104, 516],
  [1166, 328, 1323, 490],
] as const;
const VELVET = [
  [0, 0, 229, 284],
  [1106, 0, 1368, 302],
] as const;
const COLS = 10;
const ROWS = 8;

/** The cable hangs a beat behind each curtain's sweep.
 * @hot
 */
function cloth(
  points: Float32Array,
  at: number,
  box: (typeof VELVET)[number],
  time: number,
  shock: number,
  side: number,
) {
  const [x0, , x1, height] = box;
  for (let row = 0; row <= ROWS; row++) {
    const v = row / ROWS;
    const free = Math.min(1, v * 3, (1 - v) * 3);
    const sway = Math.sin(2.22 * time - 4.2 * v + side) * 6;
    const cord = Math.sin(3.65 * time - 5.8 * v + side * 0.8) * 5;
    for (let col = 0; col <= COLS; col++) {
      const u = (col * 2) / COLS - 1;
      const gain = free * (1 - u * u);
      const lift = Math.cos(2.4 * time + u * 4.8 + side) * 3;
      const tail = 1 - Math.abs(u);
      points[at++] =
        x0 +
        ((x1 - x0) * col) / COLS +
        gain * (sway + cord * tail + 12 * side * shock);
      points[at++] = height * v + gain * (lift - 7 * shock);
    }
  }
  return at;
}

/** The horn's bell arcs about the trumpeter's lips. The harp strings take the
 * echo just before the bow rocks across the neck of the cello.
 * @hot
 */
function play(
  points: Float32Array,
  at: number,
  box: (typeof BOXES)[number],
  index: number,
  time: number,
  t: number,
  lane: number,
) {
  const [left, top, right, bottom] = box;
  const delay = (2 - index) * 0.31;
  const answer = ventImpulse(t - delay, 2.05, 2.41, 2.92);
  const salute = ventImpulse(t - delay, 4.05, 4.51, 5.34);
  const lilt = answer + 0.8 * salute;
  const horn = index === 2 ? 1 : 0;
  const nod = index === 1 ? 10 * lilt : 0;
  for (let row = 0; row <= ROWS; row++) {
    const y = top + ((bottom - top) * row) / ROWS;
    const v = (row * 2) / ROWS - 1;
    const strength = (1 - v * v) * ease.linear((lane - y - 3) / 28);
    for (let col = 0; col <= COLS; col++) {
      const u = (col * 2) / COLS - 1;
      const x = left + ((right - left) * col) / COLS;
      const weight = strength * (1 - u * u);
      const hum = Math.sin(time * (4.6 + index) - u * 2.1 + v);

      const rock = index === 0 ? 12 * (1 - v) * lilt : 2.8 * hum * (1 + lilt);
      const bell = horn * Math.min(1, (1287 - x) / 62) * (23 * lilt + 4 * hum);

      points[at++] = x + weight * (rock + bell * 0.21);
      points[at++] = y + weight * (nod - bell);
    }
  }
  return at;
}

/** Two layers with the same timing. The volcano pushes air against the drapes. */
export class MountainOrchestra {
  readonly drapes;
  readonly players;

  constructor(art: PaintSource) {
    this.drapes = cutPanels(art, 'velvet', COLS, ROWS, VELVET);
    this.players = cutPanels(art, 'trumpet', COLS, ROWS, BOXES);
  }

  /** @hot */
  frame(time: number, t: number, age: number, lane: number) {
    const shock = ventImpulse(age, 0.11, 0.49, 1.47);
    const drapes = this.drapes.geometry.positions;
    const end = cloth(drapes, 0, VELVET[0], time, shock, -1);
    cloth(drapes, end, VELVET[1], time, shock, 1);
    let at = 0;
    let index = 0;
    for (const box of BOXES) {
      at = play(this.players.geometry.positions, at, box, index, time, t, lane);
      index++;
    }
  }
}
