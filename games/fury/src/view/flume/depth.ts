import { Container, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Venue } from '../../sim/content/venues';
import { flumeFossil } from './fossil';
import { paintGrid } from '../scenery/paint-grid';

const ACROSS = 23;
const ROWS = 11;
// The lagoon meets the foot of the slide at row 633 of the reef painting.
// Only the bed beneath it reaches the lane. It stays still as the tide rises.
const FOOT = 554;
const REEF_HORIZON = 633;
const REEF_LANE = 694;
const W = 1368;
const H = 912;

// Four cuts through the same bright lagoon. On later trips the visiting
// contraption changes both the view through the ribs and the undertow.
function lagoon(venue: Venue) {
  if (venue.resident?.actor === 'snorkelBones')
    return { left: 70, across: 875, speed: 1 };
  if (venue.physics === 'press')
    return { left: 929, across: -895, speed: -0.83 };
  if (venue.physics === 'gust')
    return { left: 711, across: -627, speed: -1.19 };
  return { left: 323, across: 633, speed: 0.88 };
}

function current(sea: Texture, left: number, across: number) {
  const mesh = paintGrid(sea, 'swell', ACROSS, ROWS + 2, 1, 1);
  mesh.label = 'flume current';
  mesh.autoUpdate = false;
  const { positions: p, uvs: uv } = mesh.geometry;
  let k = 0;
  for (let row = 0; row <= ROWS + 2; row++) {
    const y = row > ROWS + 1 ? H : REEF_LANE;
    for (let col = 0; col <= ACROSS; col++) {
      const u = col / ACROSS;
      // Leave the royal throne at home. The slanted shafts of light point at the slide.
      p[k] = W * u;
      uv[k++] = (left + across * u) / W;
      p[k] = H;
      uv[k++] = y / H;
    }
  }
  return mesh;
}

/** Refraction runs through the actual waterslide, including on a short screen that crops the painted sky. */
export class SunkenFlume {
  readonly view = new Container({ label: 'underwater flume' });
  private readonly sea;
  private readonly lip;
  private surface = 0;
  private line = 0;
  private time = -1;
  private fill = -1;
  private readonly speed: number;

  constructor(print: Texture, ocean: Texture, venue: Venue) {
    const { left, across, speed } = lagoon(venue);
    this.speed = speed;
    this.view.scale.set(print.width / W, print.height / H);
    this.sea = this.view.addChild(current(ocean, left, across));
    this.lip = this.view.addChild(
      paintGrid(ocean, 'tideline', ACROSS, 1, 1, 1),
    );
    this.lip.autoUpdate = false;
    const uv = this.lip.geometry.uvs;
    const stride = 2 * (ACROSS + 1);
    for (let i = 0; i <= ACROSS; i++) {
      uv[i * 2] = uv[i * 2 + stride] = (324 + (693 * i) / ACROSS) / W;
      uv[i * 2 + 1 + stride] = 27 / H;
    }
    this.view.addChild(flumeFossil(print));
  }

  /** Wait for a visible surge above the bed, independent of the trip's fade. */
  get flooded() {
    return this.fill >= 0.25;
  }

  fit(top: number, lane: number) {
    this.time = -1;
    // On a cinemascope crop leave room for every refracted row to turn.
    this.surface = Math.min(430, top * H - 24);
    const p = this.sea.geometry.positions;
    const start = 2 * (ACROSS + 1) * (ROWS + 1);
    for (let i = 0; i <= ACROSS; i++) p[start + i * 2 + 1] = lane * H;
    this.line = lane * H;
  }

  /** A short glint follows the meniscus out through the top edge. @hot */
  private cap(rise: number) {
    const p = this.sea.geometry.positions;
    const row = this.lip.geometry.positions;
    const stride = 2 * (ACROSS + 1);
    const deep = Math.min(14, rise * 0.21);
    for (let i = 0; i < stride; i += 2) {
      const x = p[i] ?? 0;
      const y = p[i + 1] ?? 0;
      row[i] = row[i + stride] = x;
      row[i + 1] = y;
      row[i + 1 + stride] = y + deep;
    }
    this.lip.geometry.getBuffer('aPosition').update();
  }

  /** Hold the dry sky through arrival, then wash up over it once. The sand is a separate fixed course. @hot */
  frame(t: number) {
    const dive = ease.smoothstep((t - 0.102) / 1.508);
    if (this.time === t) return dive === 1;
    this.time = t;
    const { positions: p, uvs: uv } = this.sea.geometry;
    const opening = dive !== this.fill;
    const rise = (this.line - this.surface) * dive;
    const depth = (FOOT - this.surface) * dive;
    const swell = Math.min(1, depth / 178);
    const drift = t * this.speed;
    let k = 0;
    for (let row = 0; row <= ROWS; row++) {
      const u = row / ROWS;
      const y = this.line - rise + depth * u;
      const source = (REEF_LANE + (REEF_HORIZON * u - REEF_LANE) * dive) / H;
      const move = swell * (1 - u) * (0.39 + Math.sin(Math.PI * u));
      for (let col = 0; col <= ACROSS; col++) {
        const x = (W * col) / ACROSS;
        const power = move * Math.min(1, col, ACROSS - col);
        const a = x * 0.022 + row * 0.84 - drift * 1.72;
        const b = x * 0.013 - row * 0.48 + drift * 1.22;
        if (opening) uv[k + 1] = source;
        p[k++] = x + power * (8.1 * Math.cos(a) + 5.3 * Math.sin(b));
        p[k++] = y + power * (8.7 * Math.sin(a) + 3.2 * Math.cos(b));
      }
    }
    if (opening) {
      this.sea.geometry.getBuffer('aUV').update();
      this.fill = dive;
    }
    this.sea.geometry.getBuffer('aPosition').update();
    this.lip.visible = dive > 0 && dive < 1;
    if (this.lip.visible) this.cap(rise);
    return dive === 1;
  }
}
