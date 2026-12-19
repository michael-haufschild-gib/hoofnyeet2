import type { Container } from 'pixi.js';
import { paintGrid, type PaintSource } from '../paint-grid';

type Quad = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
type Mend = readonly [to: Quad, from: Quad];

// Follow the hills, roofline and plaster separately behind the old sails.
// Borrow a neighbouring strip of each material so the fixed tower stays put.
const MOURNING: readonly Mend[] = [
  [
    [250, 441, 271, 427, 272, 466, 284, 456],
    [226, 437, 248, 424, 249, 463, 261, 454],
  ],
  [
    [289, 459, 315, 425, 298, 468, 327, 439],
    [314, 459, 337, 427, 321, 469, 349, 439],
  ],
  [
    [238, 515, 267, 489, 248, 525, 266, 505],
    [220, 508, 245, 484, 228, 516, 245, 500],
  ],
  [
    [267, 486, 281, 484, 266, 506, 278, 500],
    [267, 500, 276, 500, 266, 520, 274, 519],
  ],
  [
    [289, 483, 307, 488, 298, 524, 314, 530],
    [299, 492, 305, 492, 302, 499, 306, 499],
  ],
  [
    [306, 498, 325, 516, 312, 532, 320, 525],
    [325, 497, 340, 515, 328, 529, 338, 527],
  ],
  [
    [423, 507, 429, 502, 437, 525, 440, 518],
    [410, 503, 416, 500, 424, 521, 427, 515],
  ],
  [
    [444, 519, 455, 510, 447, 526, 457, 517],
    [454, 519, 465, 510, 457, 526, 468, 517],
  ],
  [
    [425, 545, 435, 527, 431, 548, 440, 531],
    [413, 544, 423, 525, 419, 548, 428, 531],
  ],
  [
    [447, 526, 458, 542, 450, 545, 455, 547],
    [456, 527, 467, 542, 456, 545, 463, 548],
  ],
];
const MEADOW: readonly Mend[] = [
  [
    [258, 502, 269, 489, 282, 535, 296, 526],
    [233, 502, 244, 489, 256, 529, 270, 527],
  ],
  [
    [297, 528, 319, 502, 304, 539, 329, 515],
    [324, 528, 346, 502, 331, 539, 356, 515],
  ],
  [
    [270, 550, 293, 549, 265, 580, 279, 579],
    [268, 574, 288, 572, 265, 581, 285, 587],
  ],
  [
    [297, 546, 307, 542, 313, 584, 328, 573],
    [324, 547, 331, 543, 339, 587, 350, 577],
  ],
];
const STEEP: Quad = [288, 464, 316, 428, 295, 468, 325, 438];
const FAR: Quad = [443, 524, 452, 514, 446, 527, 455, 516];
const HAY: Quad = [299, 528, 318, 505, 305, 536, 325, 515];

function axle(x: number, y: number, r: number): Quad {
  return [x - r, y - r, x + r, y - r, x - r, y + r, x + r, y + r];
}

function swatch(uv: Float32Array, i: number, src: Quad, art: PaintSource) {
  for (let k = 0; k < 8; k += 2) {
    uv[i + k] = (src[k] ?? 0) / art.width;
    uv[i + k + 1] = (src[k + 1] ?? 0) / art.height;
  }
}

/** Register four sails and a brass axle around the original cap.
 * @hot
 */
function turn(
  p: Float32Array,
  i: number,
  cx: number,
  cy: number,
  a: number,
  r: number,
  span: number,
) {
  let dx = Math.cos(a);
  let dy = Math.sin(a);
  for (let j = 0; j < 4; j++) {
    p[i++] = cx + dy * span * 0.38;
    p[i++] = cy - dx * span * 0.42;
    p[i++] = cx + (dx * r + dy * span) * 0.91;
    p[i++] = cy + dy * r - dx * span;
    p[i++] = cx - dy * span * 0.38;
    p[i++] = cy + dx * span * 0.42;
    p[i++] = cx + (dx * r - dy * span) * 0.91;
    p[i++] = cy + dy * r + dx * span;
    const old = dx;
    dx = -dy;
    dy = old;
  }
}

/** The nearer mill catches the gust ahead of the small mill on the next ridge. */
export class RidgeMills {
  private readonly p: Float32Array;
  private readonly first: number;
  private readonly double: boolean;

  constructor(view: Container, art: PaintSource, place: 'hearse' | 'brood') {
    this.double = place === 'hearse';
    const patches = this.double ? MOURNING : MEADOW;
    const mesh = view.addChild(
      paintGrid(
        art.picture,
        'mill',
        1,
        1,
        patches.length + (this.double ? 10 : 5),
        1,
      ),
    );
    const uv = mesh.geometry.uvs;
    const p = mesh.geometry.positions;
    let at = 0;
    for (const [to, from] of patches) {
      swatch(uv, at, from, art);
      p.set(to, at);
      at += 8;
    }
    this.first = at;
    this.p = p;
    const shaft = this.double ? axle(285.5, 478, 6) : axle(294, 540, 5);
    this.mount(at, uv, art, this.double ? STEEP : HAY, shaft);
    if (this.double) this.mount(at + 40, uv, art, FAR, axle(442, 528, 2.6));
  }

  private mount(
    at: number,
    uv: Float32Array,
    art: PaintSource,
    blade: Quad,
    hub: Quad,
  ) {
    for (let i = 0; i < 4; i++) swatch(uv, at + 8 * i, blade, art);
    swatch(uv, at + 32, hub, art);
    this.p.set(hub, at + 32);
  }

  /** @hot */
  frame(t: number) {
    const angle = t * 1.18 + 0.19 * Math.sin(1.34 * t) - 0.92;
    if (this.double) {
      turn(this.p, this.first, 285.5, 478, angle, 56, 8.6);
      turn(
        this.p,
        this.first + 40,
        442,
        528,
        t * 1.59 + 0.22 * Math.sin(1.34 * t - 0.96) - 0.88,
        20,
        3.1,
      );
    } else turn(this.p, this.first, 294, 540, angle, 46, 6.4);
  }
}
