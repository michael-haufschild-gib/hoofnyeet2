import type { Container, Texture } from 'pixi.js';
import { paintGrid, type PaintSource } from '../paint-grid';
import { ventImpulse } from '../vents/marks';
import { PierMechanism, type PierPiece } from './pieces';
import type { VenueImpact } from './response';
import { StitchedPanel } from './rigging';

const SKIN = [687, 257, 1014, 479] as const;
const COLS = 22;
const ROWS = 16;
const STEP = (COLS + 1) * 2;
const FOLDS = 6;
const THREADS = 8;
const EYE: PierPiece = [441, 153, 126, 126, 63, 63];
const SOLE: PierPiece = [146, 290, 140, 140, 70, 70];

// Record the exact triangle under each stitch. Sharing a joint with the
// underlying painting keeps the straps put through both a curl and a kick.
function stitch(table: number[], x: number, y: number, billow: number) {
  const u = ((x - SKIN[0]) * COLS) / (SKIN[2] - SKIN[0]);
  const v = ((y - SKIN[1]) * ROWS) / (SKIN[3] - SKIN[1]);
  const from = Math.floor(u) * 2 + Math.floor(v) * STEP;
  const a = u - Math.floor(u);
  const b = v - Math.floor(v);
  if (a + b <= 1) table.push(from, 1, a, b, billow);
  else table.push(from + STEP + 2, -1, 1 - a, 1 - b, billow);
}

function pleat(view: Container, sheet: Texture) {
  const mask = view.addChild(paintGrid(sheet, 'pleats', THREADS, FOLDS, 1, 1));
  const links: number[] = [];
  stitch(links, 793, 383, 0);
  stitch(links, 820, 372, 0);
  const uv = mask.geometry.uvs;
  let i = 0;
  for (let j = 0; j <= FOLDS; j++) {
    const v = j / FOLDS;
    for (let k = 0; k <= THREADS; k++) {
      const u = k / THREADS;
      const dx = (u - 0.5) * 122;
      const centre = 4 * u * (1 - u);
      const dy = (v - 0.5) * 58 + 5 * centre;
      // Foreshorten the far loop where it wraps behind the nail.
      const wrap = (1 - u) * (1 - u);
      stitch(
        links,
        824 + 0.906 * dx + 0.423 * dy + 26 * wrap * (1 - u),
        405 - 0.423 * dx + 0.906 * dy - 8 * wrap,
        centre * (0.4 + 0.8 * v),
      );
      uv[i++] = (2 + u * 140) / sheet.width;
      uv[i++] = (31 + v * 82) / sheet.height;
    }
  }
  return { links: new Float32Array(links), points: mask.geometry.positions };
}

/** @hot */
function at(p: Float32Array, links: Float32Array, j: number, axis: number) {
  const i = (links[j] ?? 0) + axis;
  const sign = links[j + 1] ?? 0;
  const start = p[i] ?? 0;
  return (
    start +
    ((p[i + sign * 2] ?? 0) - start) * (links[j + 2] ?? 0) +
    ((p[i + sign * STEP] ?? 0) - start) * (links[j + 3] ?? 0)
  );
}

class Spacing {
  private readonly pieces;
  private readonly mask;
  private readonly view: Container;
  constructor(view: Container, sheet: Texture) {
    this.view = view;
    this.pieces = new PierMechanism(view, sheet, 'distance', [EYE, EYE, SOLE]);
    this.mask = pleat(view, sheet);
  }

  /** @hot */
  frame(
    p: Float32Array,
    time: number,
    t: number,
    arch: number,
    impact: number,
    damage: VenueImpact,
  ) {
    const { links, points } = this.mask;
    const sneeze = Math.max(impact, 0.86 * damage.hit);
    const lift = 2.6 * Math.sin(time * 4.4) + arch * 3.2 - 6.1 * sneeze;
    for (let j = 10, i = 0; j < links.length; j += 5) {
      const air = (links[j + 4] ?? 0) * lift;
      points[i++] = at(p, links, j, 0) - 0.38 * air;
      points[i++] = at(p, links, j, 1) - air;
    }
    const blink = Math.max(ventImpulse(t, 0.68, 0.77, 0.84), sneeze);
    const glance = 2.98 + Math.sin(time * 2.76) * 0.73 + damage.sway * 0.91;
    const opening = 1 - 0.9 * blink;
    this.eye(p, 0, glance - 0.23, opening, 29);
    this.eye(p, 1, glance + 0.23, opening, 32);
    const mirror =
      this.view.scale.x * (this.view.parent?.scale.x ?? 1) < 0 ? -1 : 1;
    // The sneeze hammers the freezer latch. The heel inside answers it.
    const kick = sneeze - 0.16 * ventImpulse(t, 2.3, 2.52, 2.92);
    this.pieces.pose(
      2,
      651 - 32 * kick,
      515 - 21 * kick + 6 * arch,
      0.41 * mirror + 0.1 * damage.sway - 0.63 * kick,
      mirror * (0.76 + 0.31 * kick),
      0.82 + 0.28 * kick - 0.088 * arch,
    );
  }

  /** @hot */
  private eye(
    p: Float32Array,
    i: number,
    roll: number,
    open: number,
    diameter: number,
  ) {
    const links = this.mask.links;
    const x = at(p, links, 5 * i, 0);
    const y = at(p, links, 5 * i, 1);
    const c = (Math.cos(roll) * diameter) / 126;
    const s = (Math.sin(roll) * diameter) / 126;
    this.pieces.place(
      i,
      x,
      y,
      0.926 * c + 0.378 * open * s,
      -0.378 * c + 0.926 * open * s,
      0.378 * open * c - 0.926 * s,
      0.926 * open * c + 0.378 * s,
    );
  }
}

/** The frozen toe winds up before a sneeze sends its ID tag swinging. */
export class QuarantinedToe {
  private readonly toe;
  private readonly mask;
  constructor(view: Container, art: PaintSource, sheet?: Texture) {
    this.toe = new StitchedPanel(view, art, 'tag', SKIN, COLS, ROWS, [
      [828, 381, 139, 93, 0.42, 910, 417],
      [809, 373, 66, 54, 0.3, 818, 405],
      [882, 417, 66, 62, 0.2],
    ]);
    if (sheet) this.mask = new Spacing(view, sheet);
  }

  /** @hot */
  frame(
    time: number,
    t: number,
    arch: number,
    impact: number,
    damage: VenueImpact,
  ) {
    const twitch =
      ventImpulse(t, 0.04, 0.36, 0.86) -
      0.34 * ventImpulse(t, 0.89, 1.03, 1.21);
    this.toe.reset();
    this.toe.pose(
      0,
      -11 * arch + 4 * impact,
      3 * impact,
      0.143 * arch - 0.056 * impact + 0.038 * twitch,
    );
    this.toe.pose(
      1,
      -3.2 * twitch,
      -6.4 * twitch,
      0.09 * twitch + 0.076 * arch,
      1 + 0.021 * arch,
      1 - 0.046 * impact,
    );
    this.toe.pose(2, -2.5 * arch, 4.5 * impact, -0.039 * arch);
    this.mask?.frame(
      this.toe.mesh.geometry.positions,
      time,
      t,
      arch,
      impact,
      damage,
    );
  }
}
