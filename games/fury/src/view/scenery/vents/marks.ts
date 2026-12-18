import { ease } from '../../../../../../packages/core/src/index';
import { paintGrid, type PaintSource } from '../paint-grid';

type Label = Parameters<typeof paintGrid>[1];

/** Painting-space bounds. Pin the rim so the moving detail meets the still paint. */
type PaintBox = readonly [
  left: number,
  top: number,
  right: number,
  bottom: number,
];

/** Cut all instances of a material in one batch. */
export function cutPanels(
  art: PaintSource,
  label: Label,
  cols: number,
  rows: number,
  boxes: readonly PaintBox[],
) {
  const mesh = paintGrid(art.picture, label, cols, rows, boxes.length, 1);
  const uv = mesh.geometry.uvs;
  let i = 0;
  for (const [left, top, right, bottom] of boxes) {
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        uv[i++] = (left + ((right - left) * col) / cols) / art.width;
        uv[i++] = (top + ((bottom - top) * row) / rows) / art.height;
      }
    }
  }
  return mesh;
}

/** Smooth lead-in and separate release, e.g. a quick sneeze with a lazy recoil.
 * @hot
 */
export function ventImpulse(
  time: number,
  start: number,
  peak: number,
  end: number,
) {
  return time < peak
    ? ease.smoothstep((time - start) / (peak - start))
    : ease.smoothstep((end - time) / (end - peak));
}

/** Pick tiny swatches from the warm and cool sides of each material. */
export function flecks(
  art: PaintSource,
  label: Label,
  count: number,
  tones: readonly (readonly [number, number])[],
) {
  const mesh = paintGrid(art.picture, label, 1, 3, count, 0.92);
  const uv = mesh.geometry.uvs;
  let i = 0;
  for (let j = 0; j < count; j++) {
    const tone = tones[j % tones.length];
    if (!tone) throw new Error('Missing paint sample');
    for (let row = 0; row < 4; row++) {
      uv[i++] = (tone[0] - 2) / art.width;
      uv[i++] = (tone[1] + 4 - row * 2) / art.height;
      uv[i++] = (tone[0] + 2) / art.width;
      uv[i++] = (tone[1] + 4 - row * 2) / art.height;
    }
  }
  return mesh;
}

/** Point the rounded head into the wind. The trailing filament folds into it at rest.
 * @hot
 */
export function fleck(
  points: Float32Array,
  index: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  r: number,
  lane: number,
) {
  let at = index * 16;
  const w = r / Math.sqrt(dx * dx + dy * dy + 0.0001);
  for (let k = 0; k < 4; k++) {
    const p = (k - 2) / 2;
    const width = (k === 2 ? 1 : k === 1 ? 0.68 : 0) * w;
    const nextX = x + dx * p;
    const nextY = y + dy * p;
    points[at++] = nextX + dy * width;
    points[at++] = Math.min(lane, nextY - dx * width);
    points[at++] = nextX - dy * width;
    points[at++] = Math.min(lane, nextY + dx * width);
  }
}
