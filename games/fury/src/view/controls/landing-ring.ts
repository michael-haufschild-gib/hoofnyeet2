import { MeshSimple, Texture } from 'pixi.js';
import { STRIKE_CUE } from '../../sim/combat/carry';
import { STRIKE } from '../../sim/tuning';
import type { Side } from '../../sim/types/types';

/** The shrinking cue meets the ink on the floor at this ellipse. */
export const STRIKE_MARK = { radius: 30, height: 9, y: 10 };
const ASPECT = STRIKE_MARK.height / STRIKE_MARK.radius;
const GROWTH = 150;
const HALF_STROKE = 2;

// Match Pixi's ellipse subdivision, including the changes in density as it closes.
function quadrant(open: number) {
  const rx = STRIKE_MARK.radius + open;
  const ry = STRIKE_MARK.height + open * ASPECT;
  return Math.ceil(2.3 * Math.sqrt(rx + ry));
}

const FIRST = quadrant(0);
const LAST = quadrant(STRIKE_CUE * GROWTH);

/** The ellipse scales uniformly. Store each unit point and the fixed miter
 * offset separately so the four-unit stroke never scales with the radius. */
function outline(n: number) {
  const path = new Float64Array(4 * (4 * n + 2));
  const step = Math.PI / (2 * n);
  const cos = Math.cos(step);
  const sin = Math.sin(step);
  let x = 1;
  let y = 0;
  let ux = ASPECT * (1 + cos);
  let uy = -sin;
  const length = Math.sqrt(ux * ux + uy * uy);
  ux /= length;
  uy /= length;
  // Pixi closes a stroke at the midpoint of the last edge.
  path[0] = (1 + cos) / 2;
  path[1] = (-ASPECT * sin) / 2;
  path[2] = HALF_STROKE * ux;
  path[3] = HALF_STROKE * uy;
  path.set(path.subarray(0, 4), path.length - 4);
  for (let i = 4; i < path.length - 4; i += 4) {
    const nextX = x * cos - y * sin;
    const nextY = y * cos + x * sin;
    const dx = ASPECT * (x + nextX);
    const dy = y + nextY;
    const len = Math.sqrt(dx * dx + dy * dy);
    const vx = dx / len;
    const vy = dy / len;
    // Project the miter onto both adjacent unit normals.
    const scale = HALF_STROKE / (1 + ux * vx + uy * vy);
    path[i] = x;
    path[i + 1] = ASPECT * y;
    path[i + 2] = scale * (ux + vx);
    path[i + 3] = scale * (uy + vy);
    x = nextX;
    y = nextY;
    ux = vx;
    uy = vy;
  }
  return path;
}

const paths = Array.from({ length: LAST - FIRST + 1 }, (_, i) =>
  outline(FIRST + i),
);

/** One batched strip per lane, with a fixed backing store for every radius. */
export class LandingRing extends MeshSimple {
  private readonly sizes;
  private readonly center: number;
  private early = -1;

  constructor(side: Side) {
    const vertices = new Float32Array(4 * (4 * LAST + 2));
    const indices = new Uint32Array(3 * (vertices.length / 2 - 2));
    for (let i = 0; i < indices.length; i++) {
      indices[i] = Math.floor(i / 3) + (i % 3);
    }
    super({ texture: Texture.WHITE, vertices, indices });
    this.center = side * STRIKE;
    this.sizes = paths.map((path) => ({
      path,
      xy: vertices.subarray(0, path.length),
      triangles: indices.subarray(0, 3 * (path.length / 2 - 2)),
    }));
    this.autoUpdate = false;
    const geometry = this.geometry;
    geometry.batchMode = 'batch';
    this.once('destroyed', () => geometry.destroy(true));
  }

  /** The nearest arrival sets the current radius, with no time quantization. @hot */
  closeIn(due: number | undefined) {
    this.visible = due !== undefined;
    if (due === undefined) return;
    const early = Math.max(0, due);
    if (this.early === early) return;
    this.early = early;
    const open = early * GROWTH;
    const size = this.sizes[quadrant(open) - FIRST];
    if (!size) return;
    const { path, xy, triangles } = size;
    const radius = STRIKE_MARK.radius + open;
    for (let i = 0; i < xy.length; i += 4) {
      const x = this.center + (path[i] ?? 0) * radius;
      const y = STRIKE_MARK.y + (path[i + 1] ?? 0) * radius;
      const dx = path[i + 2] ?? 0;
      const dy = path[i + 3] ?? 0;
      xy[i] = x - dx;
      xy[i + 1] = y - dy;
      xy[i + 2] = x + dx;
      xy[i + 3] = y + dy;
    }
    this.alpha = 0.9 - early * 0.7;
    if (this.geometry.indices !== triangles) this.geometry.indices = triangles;
    this.geometry.positions = xy;
  }
}
