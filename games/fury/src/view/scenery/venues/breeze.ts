import type { Container } from 'pixi.js';
import type { PaintSource } from '../paint-grid';
import { cutPanels } from '../vents/marks';

type Band = 'ribbon' | 'breeze' | 'tideline';
const FLOW = {
  breeze: [0.83, 12.6, 3.2, 4.4],
  ribbon: [5.4, 2.2, 6.3, 11],
  tideline: [2.61, 5.6, 2.25, 11],
} as const;
const CUTS = 12;
const ROWS = 6;

/** The church veil, windsocks and pennants pull at one end. A slower gust
 * gets to each bank of cloud in the same direction as the fabric below.
 */
export class DraftBands {
  private readonly strip;
  private readonly kind: Band;
  private readonly art: PaintSource;

  constructor(
    view: Container,
    art: PaintSource,
    kind: Band,
    boxes: Parameters<typeof cutPanels>[4],
  ) {
    this.strip = view.addChild(cutPanels(art, kind, CUTS, ROWS, boxes));
    this.kind = kind;
    this.art = art;
  }

  /** @hot */
  frame(time: number, lane: number, pull = 0) {
    const { positions, uvs } = this.strip.geometry;
    const tied = this.kind === 'ribbon';
    const [speed, drift, height, wave] = FLOW[this.kind];
    let i = 0;
    while (i < uvs.length) {
      const phase = time * speed - (uvs[i] ?? 0) * 29;
      for (let col = 0; col <= CUTS; col++) {
        const u = col / CUTS;
        const a = phase - u * wave;
        const pressure = Math.sin(a * 0.59 + 1.4);
        const side = Math.cos(a);
        const curl = Math.sin(a);
        const tension =
          Math.min(1, 4.3 * u, 5.9 * (1 - u)) * (tied ? u * 1.23 : 1);
        i = this.column(
          i,
          positions,
          uvs,
          lane,
          tension,
          side * drift,
          height * (curl + 0.24 * pressure + 0.59 * pull),
          height * side,
          pressure * drift,
        );
      }
      i += (CUTS + 1) * ROWS * 2;
    }
  }

  /** @hot */
  private column(
    at: number,
    p: Float32Array,
    uv: Float32Array,
    lane: number,
    tension: number,
    dx: number,
    dy: number,
    twist: number,
    wind: number,
  ) {
    for (let row = 0; row <= ROWS; row++) {
      const j = at + row * (CUTS + 1) * 2;
      const y = (uv[j + 1] ?? 0) * this.art.height;
      const across = row / 3 - 1;
      const seal =
        (1 - across * across) * Math.max(0, Math.min(1, (lane - y - 9) / 12));
      p[j] =
        (uv[j] ?? 0) * this.art.width + tension * seal * (dx + wind * across);
      p[j + 1] = y + tension * seal * (dy + twist * across * 0.33);
    }
    return at + 2;
  }
}
