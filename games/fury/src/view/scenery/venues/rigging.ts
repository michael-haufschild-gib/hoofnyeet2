import type { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { PaintSource } from '../paint-grid';
import { cutPanels } from '../vents/marks';

type Label = Parameters<typeof cutPanels>[1];
type Frame = readonly [number, number, number, number];
type Pin = readonly [
  x: number,
  y: number,
  rx: number,
  ry: number,
  rigid: number,
  pivotX?: number,
  pivotY?: number,
];

// Attach once in painting space. Rounded rectangular footprints give hard
// features like a drawer front a rigid centre and a softer falloff into ice.
function weights(p: Float32Array, pin: Pin, cols: number, rows: number) {
  const [cx, cy, rx, ry, rigid, ax = cx, ay = cy] = pin;
  const links: number[] = [];
  const stride = (cols + 1) * 2;
  for (let row = 1; row < rows; row++) {
    for (let col = 1; col < cols; col++) {
      const i = row * stride + col * 2;
      const x = p[i] ?? 0;
      const y = p[i + 1] ?? 0;
      const a = (x - cx) / rx;
      const b = (y - cy) / ry;
      const r = Math.sqrt(Math.sqrt(a * a * a * a + b * b * b * b));
      if (r >= 1) continue;
      links.push(i, x - ax, y - ay, ease.smoothstep((1 - r) / (1 - rigid)));
    }
  }
  return new Float32Array(links);
}

/** A joint moves its own part of a contiguous painted surface. Blend only the
 * affected vertices, leaving the sewn outline fixed against the background.
 */
export class StitchedPanel {
  readonly mesh;
  private readonly positions: Float32Array;
  private readonly rest: Float32Array;
  private readonly joints: Float32Array[];

  constructor(
    view: Container,
    art: PaintSource,
    label: Label,
    frame: Frame,
    cols: number,
    rows: number,
    pins: readonly Pin[],
  ) {
    const mesh = view.addChild(cutPanels(art, label, cols, rows, [frame]));
    this.mesh = mesh;
    this.positions = mesh.geometry.positions;
    const rest = new Float32Array(this.positions.length);
    const uv = mesh.geometry.uvs;
    for (let i = 0; i < rest.length; i += 2) {
      rest[i] = (uv[i] ?? 0) * art.width;
      rest[i + 1] = (uv[i + 1] ?? 0) * art.height;
    }
    this.rest = rest;
    this.joints = pins.map((pin) => weights(rest, pin, cols, rows));
  }

  /** @hot */
  reset() {
    this.positions.set(this.rest);
  }

  /** @hot */
  pose(id: number, dx: number, dy: number, angle = 0, sx = 1, sy = 1) {
    const link = this.joints[id];
    if (!link) return;
    const p = this.positions;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const xx = c * sx - 1;
    const xy = s * sx;
    const yx = -s * sy;
    const yy = c * sy - 1;
    for (let j = 0; j < link.length; j += 4) {
      const i = link[j] ?? 0;
      const x = link[j + 1] ?? 0;
      const y = link[j + 2] ?? 0;
      const w = link[j + 3] ?? 0;
      p[i] = (p[i] ?? 0) + w * (dx + x * xx + y * yx);
      p[i + 1] = (p[i + 1] ?? 0) + w * (dy + x * xy + y * yy);
    }
  }
}

/** Keep costume movements in 192-square stage coordinates, including a
 * solitary texture whose source is taller than it is wide.
 */
export function passenger(
  view: Container,
  picture: PaintSource['picture'],
  pins: readonly Pin[],
) {
  const art = { picture, width: 192, height: 192 };
  const actor = new StitchedPanel(
    view,
    art,
    'passenger',
    [0, 0, 192, 192],
    10,
    14,
    pins,
  );
  actor.mesh.pivot.set(96);
  return actor;
}

/** Keep the hidden half inside the opening while the actor emerges.
 * @hot
 */
export function revealPassenger(
  actor: StitchedPanel,
  x: number,
  y: number,
  w: number,
  h: number,
  top: number,
  base: number,
) {
  const { mesh } = actor;
  mesh.position.set(x, y);
  mesh.scale.set(w / 192, h / 192);
  const lo = 96 + ((top - y) * 192) / h;
  const hi = 96 + ((base - y) * 192) / h;
  const points = mesh.geometry.positions;
  for (let j = 1; j < points.length; j += 2)
    points[j] = Math.max(lo, Math.min(hi, points[j] ?? 0));
}
