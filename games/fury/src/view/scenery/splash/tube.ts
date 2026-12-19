import { type Container, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintGrid } from '../paint-grid';

const SLICES = 12;

/** Keep each knot at the same material coordinate as the wall, hand or post carrying it. */
export class VenueTube {
  readonly view;

  constructor(
    layer: Container,
    page: Texture,
    count: number,
    material: 'gut-string' | 'flush-pipe',
  ) {
    const tube = paintGrid(page, material, SLICES, 1, count, 1);
    const uv = tube.geometry.uvs;
    let i = 0;
    for (let row = 0; row < 2; row++) {
      for (let x = 0; x <= SLICES; x++) {
        const t = x / SLICES;
        if (material === 'flush-pipe') {
          const y = 274 - 116 * t;
          uv[i++] = (199 + 8 * t + 28 * row) / 576;
          uv[i++] = y / 432;
        } else {
          uv[i++] = (11 + 121 * t) / 576;
          uv[i++] = (331 + 56 * row) / 432;
        }
      }
    }
    for (let j = 1; j < count; j++) uv.copyWithin(j * i, 0, i);
    this.view = layer.addChild(tube);
  }

  /** The strip's normal follows the tangent even when one friar takes the entire load. @hot */
  wind(
    slot: number,
    ax: number,
    ay: number,
    cx: number,
    cy: number,
    bx: number,
    by: number,
    radius: number,
    passenger = -1,
  ) {
    const xy = this.view.geometry.positions;
    const stride = 2 * (SLICES + 1);
    let i = 2 * slot * stride;
    for (let j = 0; j <= SLICES; j++) {
      const t = j / SLICES;
      const u = 1 - t;
      const dx = u * (cx - ax) + t * (bx - cx);
      const dy = u * (cy - ay) + t * (by - cy);
      const x = ax * u * u + 2 * t * u * cx + t * t * bx;
      const y = ay * u * u + 2 * t * u * cy + t * t * by;
      const swell =
        passenger < 0 || passenger > 1.2
          ? 0
          : 11 * ease.smoothstep(1 - 5 * Math.abs(t - passenger));
      const r = (radius + swell) / Math.sqrt(dx * dx + dy * dy + 0.01);
      xy[i] = x - dy * r;
      xy[i + 1] = y + dx * r;
      xy[i + stride] = x + dy * r;
      xy[i + stride + 1] = y - dx * r;
      i += 2;
    }
  }
}
