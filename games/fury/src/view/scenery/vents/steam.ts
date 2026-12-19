import { paintGrid, type PaintSource } from '../paint-grid';
import { ventImpulse } from './marks';

type Knot = readonly [x: number, y: number, radius: number];
type Draft = readonly [
  delay: number,
  a: Knot,
  b: Knot,
  c: Knot,
  d: Knot,
  e: Knot,
];

const DRAFTS = {
  candy: [
    [
      0,
      [621, 276, 19],
      [644, 249, 40],
      [712, 211, 78],
      [748, 162, 104],
      [747, 94, 113],
    ],
    [
      0.16,
      [389, 287, 24],
      [400, 245, 54],
      [446, 202, 117],
      [471, 147, 133],
      [485, 80, 133],
    ],
    [
      0.32,
      [870, 131, 17],
      [877, 105, 32],
      [890, 74, 73],
      [921, 34, 86],
      [939, 0, 102],
    ],
    [
      0.48,
      [1061, 221, 21],
      [1079, 176, 53],
      [1117, 125, 102],
      [1164, 70, 135],
      [1231, 0, 136],
    ],
  ],
  jurassic: [
    [
      0.11,
      [859, 279, 17],
      [867, 240, 36],
      [882, 177, 63],
      [902, 95, 87],
      [942, 0, 102],
    ],
    [
      0,
      [919, 279, 20],
      [941, 235, 38],
      [992, 177, 58],
      [1037, 97, 77],
      [1058, 0, 66],
    ],
  ],
  opera: [
    [
      0,
      [396, 146, 66],
      [442, 118, 109],
      [514, 84, 160],
      [589, 40, 185],
      [640, 0, 187],
    ],
    [
      0.15,
      [272, 107, 42],
      [262, 84, 45],
      [262, 60, 62],
      [266, 32, 84],
      [269, 0, 99],
    ],
  ],
} as const;

const ACROSS = 6;
const ROWS = 12;

function plume(uv: Float32Array, at: number, art: PaintSource, pipe: Draft) {
  const [, a, b, c, d, e] = pipe;
  const route = [a, b, c, d, e];
  for (let row = 0; row <= ROWS; row++) {
    const from = Math.min(3, Math.floor(row / 3));
    const lower = route[from] ?? a;
    const upper = route[from + 1] ?? e;
    const v = row / 3 - from;
    const x = lower[0] + v * (upper[0] - lower[0]);
    const y = lower[1] + v * (upper[1] - lower[1]);
    const radius = lower[2] + v * (upper[2] - lower[2]);
    for (let j = 0; j <= ACROSS; j++) {
      uv[at++] = (x + radius * (j / 3 - 1)) / art.width;
      uv[at++] = y / art.height;
    }
  }
  return at;
}

/** The rise follows the middle of the flue as the banks spread.
 * @hot
 */
function tangent(uv: Float32Array, at: number) {
  const stride = (ACROSS + 1) * 2;
  return ((uv[at + stride] ?? 0) - (uv[at - stride] ?? 0)) * 0.5;
}

/** Hot gas rises between two rolling vortices. A pressure wave takes a second
 * to reach the head of the plume, swelling the banks on the way up.
 * @hot
 */
function convect(
  points: Float32Array,
  uv: Float32Array,
  at: number,
  art: PaintSource,
  time: number,
  release: number,
) {
  for (let row = 0; row <= ROWS; row++) {
    const u = row / ROWS;
    const dx = tangent(uv, at + ACROSS) * art.width;
    const dy = tangent(uv, at + ACROSS + 1) * art.height;
    const radius =
      ((uv[at + ACROSS * 2] ?? 0) - (uv[at] ?? 0)) * art.width * 0.5;
    const phase = 3.1 * time - u * 11.7;
    const wave = ventImpulse(release - u * 1.05, -0.19, 0.12, 0.81);
    const curl = Math.sin(phase);
    const draft = Math.cos(phase * 0.64 + 0.31);
    const roll = Math.cos(phase);
    const envelope = Math.min(1, row * 0.55, (ROWS - row) * 0.48);
    for (let j = 0; j <= ACROSS; j++) {
      const s = j / 3 - 1;
      const seal = envelope * (1 - s * s);
      const rise = seal * (0.67 * wave + 0.35 * curl + 0.41 * s * roll);
      const push =
        seal * radius * (0.075 * draft + 0.082 * roll + 0.27 * s * wave);
      points[at] = (uv[at] ?? 0) * art.width + dx * rise + push;
      at++;
      points[at] = (uv[at] ?? 0) * art.height + dy * rise;
      at++;
    }
  }
  return at;
}

/** The pressure front follows the visible path of each chimney, vent or crater. */
export class VentSteam {
  readonly mesh;
  private readonly art: PaintSource;
  private readonly columns: readonly Draft[];

  constructor(art: PaintSource, realm: keyof typeof DRAFTS | readonly Draft[]) {
    this.art = art;
    this.columns = typeof realm === 'string' ? DRAFTS[realm] : realm;
    this.mesh = paintGrid(
      art.picture,
      'steam',
      ACROSS,
      ROWS,
      this.columns.length,
      1,
    );
    let i = 0;
    for (const column of this.columns)
      i = plume(this.mesh.geometry.uvs, i, art, column);
  }

  /** @hot */
  frame(time: number, release: number) {
    const { positions, uvs } = this.mesh.geometry;
    let i = 0;
    for (const pipe of this.columns) {
      i = convect(
        positions,
        uvs,
        i,
        this.art,
        time + pipe[0] * 4,
        release - pipe[0],
      );
    }
  }
}
