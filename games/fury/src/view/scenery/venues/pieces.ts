import type { Container, Texture } from 'pixi.js';
import { paintGrid } from '../paint-grid';

/** A piece of painted hardware and its pivot in local pixels. */
export type PierPiece = readonly [
  left: number,
  top: number,
  width: number,
  height: number,
  pivotX: number,
  pivotY: number,
];

/** Mechanical parts packed in draw order. One mesh per machine, no subtextures. */
export class PierMechanism {
  private readonly points: Float32Array;
  private readonly pieces: readonly PierPiece[];

  constructor(
    view: Container,
    sheet: Texture,
    kind: 'wheel' | 'claw' | 'distance',
    pieces: readonly PierPiece[],
  ) {
    this.pieces = pieces;
    const mesh = view.addChild(paintGrid(sheet, kind, 1, 1, pieces.length, 1));
    this.points = mesh.geometry.positions;
    const uv = mesh.geometry.uvs;
    let at = 0;
    for (const [left, top, width, height] of pieces) {
      for (let j = 0; j < 4; j++) {
        uv[at++] = (left + 0.5 + (j % 2) * (width - 1)) / sheet.width;
        uv[at++] = (top + 0.5 + (j >> 1) * (height - 1)) / sheet.height;
      }
    }
  }

  /** Preserve the projection of an oblique wheel as the face spins.
   * @hot
   */
  place(
    i: number,
    x: number,
    y: number,
    xx: number,
    xy: number,
    yx: number,
    yy: number,
  ) {
    const part = this.pieces[i];
    if (!part) return;
    const p = this.points;
    const x0 = x - part[4] * xx - part[5] * yx;
    const y0 = y - part[4] * xy - part[5] * yy;
    const at = i * 8;
    p[at] = x0;
    p[at + 1] = y0;
    p[at + 2] = x0 + part[2] * xx;
    p[at + 3] = y0 + part[2] * xy;
    p[at + 4] = x0 + part[3] * yx;
    p[at + 5] = y0 + part[3] * yy;
    p[at + 6] = x0 + part[2] * xx + part[3] * yx;
    p[at + 7] = y0 + part[2] * xy + part[3] * yy;
  }

  /** @hot */
  pose(i: number, x: number, y: number, angle = 0, sx = 1, sy = sx) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    this.place(i, x, y, c * sx, s * sx, -s * sy, c * sy);
  }

  /** Nest both eyes in the frame of the preceding cabin or egg so recoil
   * and compression travel through the whole face before the pupils roll.
   * @hot
   */
  eyes(
    body: number,
    x: number,
    y: number,
    gap: number,
    size: number,
    open: number,
    roll: number,
  ) {
    const piece = this.pieces[body];
    if (!piece) return;
    const i = body * 8;
    const p = this.points;
    const px = p[i] ?? 0;
    const py = p[i + 1] ?? 0;
    const dx = ((p[i + 2] ?? 0) - px) / piece[2];
    const dy = ((p[i + 3] ?? 0) - py) / piece[2];
    const ax = ((p[i + 4] ?? 0) - px) / piece[3];
    const ay = ((p[i + 5] ?? 0) - py) / piece[3];
    const c = (Math.cos(roll) * size) / 64;
    const s = (Math.sin(roll) * size) / 64;
    for (let j = 0; j < 2; j++) {
      const u = x + (j === 0 ? -gap : gap);
      this.place(
        body + 1 + j,
        px + u * dx + y * ax,
        py + u * dy + y * ay,
        dx * c + open * ax * s,
        dy * c + open * ay * s,
        open * ax * c - dx * s,
        open * ay * c - dy * s,
      );
    }
  }

  /** A small overlap keeps adjoining rim segments watertight at grazing angles.
   * @hot
   */
  brace(
    i: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width: number,
  ) {
    const piece = this.pieces[i];
    if (!piece) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const normal = width / piece[3] / Math.sqrt(dx * dx + dy * dy + 0.0001);
    const tangent = 1.035 / piece[2];
    this.place(
      i,
      (x0 + x1) * 0.5,
      (y0 + y1) * 0.5,
      dx * tangent,
      dy * tangent,
      -dy * normal,
      dx * normal,
    );
  }
}
