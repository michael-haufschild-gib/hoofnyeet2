import { type Container, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintGrid, type PaintSource } from '../paint-grid';

const COLUMNS = 42;
const QUADS = COLUMNS * 2;
const CENTRE = -161;
const EDGE = 109;
const STRIDE = (COLUMNS + 1) * 2;

function teeth(texture: Texture) {
  const zip = paintGrid(texture, 'zipper', 1, 1, QUADS, 1);
  const uv = zip.geometry.uvs;
  for (let i = 0; i < uv.length; i += 2) {
    uv[i] = (i % 4 === 0 ? 481 : 525) / 576;
    uv[i + 1] = (i % 8 < 4 ? 359 : 381) / 432;
  }
  return zip;
}

function lining(panel: PaintSource) {
  const mouth = paintGrid(panel.picture, 'nave', COLUMNS, 1, 1, 1);
  const uv = mouth.geometry.uvs;
  for (let i = 0; i < STRIDE; i += 2) {
    uv[i] = uv[i + STRIDE] = (289 + 7 * i) / panel.width;
    uv[i + 1] = 51 / panel.height;
    uv[STRIDE + i + 1] = 355 / panel.height;
  }
  mouth.tint = 0x712044;
  return mouth;
}

/** Two patches of the original nave peel back to expose the dark pink lining. */
export class TornNave {
  private readonly panel;
  private readonly room;
  private readonly dark;
  private readonly zip;
  private readonly edge;
  private lastSize = 0;
  private lastGround = 0;
  private lastX = 0;
  private half = 0;

  constructor(room: Container, panel: PaintSource, page: Texture) {
    this.panel = panel;
    this.room = room;
    this.dark = room.addChild(lining(panel));
    this.edge = room.addChild(
      paintGrid(panel.picture, 'nave', COLUMNS, 3, 2, 1),
    );
    this.zip = room.addChild(teeth(page));
  }

  /** Sample the precise patch beneath each lip, including after a phone rotation. @hot */
  private register(half: number) {
    const { x, y, scale } = this.room;
    const size = scale.x;
    if (
      half === this.half &&
      x === this.lastX &&
      y === this.lastGround &&
      size === this.lastSize
    )
      return;
    this.lastSize = size;
    this.lastGround = y;
    this.lastX = x;
    this.half = half;
    const uv = this.edge.geometry.uvs;
    let i = 0;
    for (let row = 0; row < 8; row++) {
      const v = CENTRE + EDGE * ((row < 4 ? row : row - 1) / 3 - 1);
      for (let col = 0; col <= COLUMNS; col++) {
        const u = half * ((2 * col) / COLUMNS - 1);
        uv[i++] = (x + size * u) / this.panel.width;
        uv[i++] = (y + size * v) / this.panel.height;
      }
    }
    this.edge.geometry.getBuffer('aUV').update();
  }

  /** Pull toward one hand, pin the top and bottom to the unbroken wall. @hot */
  frame(left: number, right: number, span: number, gape: number, lean: number) {
    const opened = gape > 0;
    this.edge.visible = this.dark.visible = this.zip.visible = opened;
    if (!opened) return;
    const half = 227 + 111 * span;
    this.register(half);
    const holes = this.dark.geometry.positions;
    const lip = this.edge.geometry.positions;
    const metal = this.zip.geometry.positions;
    for (let j = 0; j <= COLUMNS; j++) {
      const x = half * ((2 * j) / COLUMNS - 1);
      const extent = x < 0 ? left : right;
      const z = ease.smoothstep((extent - Math.abs(x)) / (0.67 * extent + 1));
      const swell = z * (1 - 0.12 * Math.cos(0.061 * x + lean));
      const width = gape * swell;
      const y = CENTRE + 8 * lean * z;
      const i = j * 2;
      holes[i] = holes[STRIDE + i] = x;
      holes[i + 1] = y - width - 0.25 * z;
      holes[STRIDE + i + 1] = y + width + 0.25 * z;
      for (let row = 0; row < 4; row++) {
        const fixed = row / 3;
        const d = EDGE * fixed + width * (1 - fixed);
        const centre = y + (CENTRE - y) * fixed;
        const skew = z * (1 - fixed) * lean * 11 * fixed;
        lip[(3 - row) * STRIDE + i] = x + skew;
        lip[(3 - row) * STRIDE + i + 1] = centre - d;
        lip[(4 + row) * STRIDE + i] = x - skew;
        lip[(4 + row) * STRIDE + i + 1] = centre + d;
      }
      if (j < COLUMNS)
        catches(metal, j, x, y, width, Math.min(1, width / 9), half);
    }
  }
}

function catches(
  positions: Float32Array,
  j: number,
  x: number,
  y: number,
  width: number,
  open: number,
  half: number,
) {
  const step = (2 * half) / COLUMNS;
  for (let i = 0; i < 2; i++) {
    const dir = 2 * i - 1;
    const k = 8 * (2 * j + i);
    const near = x + 0.15 * step * dir;
    const far = near + 0.74 * step * open;
    positions[k] = positions[k + 4] = near;
    positions[k + 2] = positions[k + 6] = far;
    positions[k + 1] = positions[k + 3] = y + dir * (width - 6 * open);
    positions[k + 5] = positions[k + 7] = y + dir * (width + 4 * open);
  }
}
