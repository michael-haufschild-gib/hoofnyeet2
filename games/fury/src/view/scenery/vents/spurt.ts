import { ease } from '../../../../../../packages/core/src/index';
import { paintGrid, type PaintSource } from '../paint-grid';

const ROWS = 10;
type Spray = readonly [
  range: number,
  drop: number,
  loft: number,
  flight: number,
  release: number,
  width: number,
];

/** A rippling sheet of lava between the first spurt and the flying droplets. */
export class LavaArcs {
  readonly mesh;

  constructor(art: PaintSource, count: number, x: number, y: number) {
    this.mesh = paintGrid(art.picture, 'magma', 2, ROWS, count, 0.9);
    const uv = this.mesh.geometry.uvs;
    let at = 0;
    for (let j = 0; j < count; j++) {
      for (let row = 0; row <= ROWS; row++) {
        for (let col = -1; col <= 1; col++) {
          uv[at++] = (x + col * 7) / art.width;
          uv[at++] = (y + row * 1.4) / art.height;
        }
      }
    }
  }

  /** A row is one instant of discharge. The tail stays attached until
   * the valve closes, then narrows as the head pulls away.
   * @hot
   */
  throw(
    index: number,
    age: number,
    ox: number,
    oy: number,
    arc: Spray,
    force: number,
    lane: number,
  ) {
    const [range, fall, rise, life, duration, width] = arc;
    const dx = range * force;
    const drop = Math.min(fall, lane - oy - 5);
    let at = index * (ROWS + 1) * 6;
    const p = this.mesh.geometry.positions;
    for (let row = 0; row <= ROWS; row++) {
      const u = row / ROWS;
      const t = ease.linear((age - (1 - u) * duration) / life);
      const x = ox + t * dx;
      const y = oy + t * drop - 4 * rise * t * (1 - t);
      const dy = drop - 4 * rise * (1 - 2 * t);
      const seal = Math.min(1, u * 3, (1 - u) * 6, t * 15, (1 - t) * 5);
      const pulse = 0.9 + 0.24 * Math.sin(11 * u + 6 * age);
      const radius = (width * seal * pulse) / Math.sqrt(dx * dx + dy * dy);
      for (let col = -1; col <= 1; col++) {
        p[at++] = x + col * dy * radius;
        p[at++] = Math.min(lane, y - col * dx * radius);
      }
    }
  }
}
