import { Container, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import { paintGrid } from '../paint-grid';
import { midwayJoint } from './mechanism';
import { type WashClap, WashSurfer } from './surfer';
import type { MidwaySheet } from './pages';

const FACE = 8;
const LIP = 21;
const ROWS = FACE + LIP;
const SHORE = 10;
const SHORE_WIDTH = 0.413;
const BANDS = [625, 644, 629, 657, 664] as const;
const INTERVALS = BANDS.length - 1;

// This narrow run of clear water lies between the first promontory and the washer.
function water(plate: Texture, rows: number, step: number) {
  const glass = paintGrid(plate, 'swell', INTERVALS, rows, 1, 1);
  const uv = glass.geometry.uvs;
  let k = 0;
  for (let row = 0; row <= rows; row++)
    for (const y of BANDS) {
      uv[k++] = (353 + step * row) / 1368;
      uv[k++] = y / 912;
    }
  glass.autoUpdate = false;
  glass.tint = 0x93e2ff;
  return glass;
}

// The foam already curls around the porthole. Unwrap its clean sector to follow both sides of a breaker.
function spume(sheet: MidwaySheet, rows: number, copies: number) {
  const crest = paintGrid(sheet.frame('suds'), 'spindrift', 1, rows, copies, 1);
  crest.autoUpdate = false;
  const uv = crest.geometry.uvs;
  let k = 0;
  for (let j = 0; j < copies; j++)
    for (let row = 0; row <= rows; row++) {
      const a = 0.44 + 1.14 * (j === 0 ? 1 - row / rows : row / rows);
      const c = Math.cos(a) / 162;
      const s = Math.sin(a) / 162;
      uv[k++] = 0.5 + 78 * c;
      uv[k++] = 0.5 + 78 * s;
      uv[k++] = 0.5 + 43 * c;
      uv[k++] = 0.5 + 43 * s;
    }
  return crest;
}

/** A standing wave made of the actual painted shallows and the washing machine's foamy rim. */
export class WashBreaker {
  private readonly wall;
  private readonly flow;
  private readonly foam;
  private readonly shoal;
  private readonly lace;
  private readonly surfer;
  private readonly spray;
  private readonly side;
  private limit = 0;
  private lane = 0;
  private width = 0;
  private edge = 0;
  private eyeX = 0;
  private eyeY = 0;
  private span = 0;
  private height = 0;
  private charge = 0;
  private wind = 0;
  private time = -1;

  constructor(
    parent: Container,
    divers: Container,
    picture: Texture,
    parts: MidwaySheet,
    side: Side,
  ) {
    this.side = side;
    this.shoal = parent.addChild(water(picture, SHORE, -93 / SHORE));
    this.lace = parent.addChild(spume(parts, SHORE, 1));
    this.lace.label = 'still surf';
    this.shoal.label = side < 0 ? 'port shallows' : 'starboard shallows';
    this.wall = parent.addChild(
      new Container({ label: 'rolling wash', visible: false }),
    );
    this.flow = this.wall.addChild(water(picture, ROWS, 253 / ROWS));
    this.flow.label = side < 0 ? 'port breaker' : 'starboard breaker';
    this.foam = this.wall.addChild(spume(parts, ROWS, 2));
    this.spray = Array.from({ length: 9 }, (_, i) => {
      const jet = i === 6 || i === 8;
      const cap = midwayJoint(
        this.wall,
        parts,
        jet ? 'spray' : 'foam',
        0,
        0,
        23,
        32,
      );
      const bias = 1.19 + 0.117 * Math.cos(3.521 * i);
      const row = (FACE + 5 + 2 * i) * 2 * BANDS.length;
      return { cap, jet, row, bias, unit: jet ? 63 : 47 };
    });
    this.surfer = new WashSurfer(this.wall, divers, parts, side);
  }

  /** Draw a fixed beach below the lane. Only a refit moves this part of the set. */
  fit(width: number, ground: number, lane: number, limit: number) {
    this.width = width;
    this.surfer.fit(width, lane);
    this.lane = Math.max(0, lane);
    this.limit = limit;
    this.edge = -Math.max(18, 0.032 * width);
    this.time = -1;
    this.wall.x = this.lace.x = this.shoal.x = this.side === 1 ? width : 0;
    this.wall.scale.x = this.lace.scale.x = this.shoal.scale.x = -this.side;
    const p = this.shoal.geometry.positions;
    const lip = this.lace.geometry.positions;
    const broad = Math.min(limit * 0.226, (ground - lane) * 0.254);
    let k = 0;
    for (let i = 0; i <= SHORE; i++) {
      const u = i / SHORE;
      const y = lane + (ground - lane) * u;
      const end = limit * (SHORE_WIDTH + 0.043 * u + 0.321 * u * u);
      const high =
        broad * ease.smoothstep(2 * u) * (1 + 0.103 * Math.sin(17 * u));
      lip[i * 4] = end - high * 0.62;
      lip[i * 4 + 1] = y;
      lip[i * 4 + 2] = end + high * 0.38;
      lip[i * 4 + 3] = y;
      for (let j = 0; j <= INTERVALS; j++) {
        p[k++] = this.edge + ((end - this.edge) * j) / INTERVALS;
        p[k++] = y;
      }
    }
    this.shoal.geometry.getBuffer('aPosition').update();
    this.lace.geometry.getBuffer('aPosition').update();
  }

  /** Each cross-section carries the same moving bands of clear water and two separate foam lips. @hot */
  private cut(row: number, x: number, y: number, inside: number, low: number) {
    const dx = inside - x;
    const dy = low - y;
    const phase = row * 0.449 - this.time * 2.33;
    const flow = this.flow.geometry.positions;
    for (let col = 0; col <= INTERVALS; col++) {
      const u = col / INTERVALS;
      const r =
        u + u * (1 - u) * 0.291 * Math.min(1, row) * Math.sin(phase - 4 * u);
      const i = 2 * (BANDS.length * row + col);
      flow[i] = x + dx * r;
      flow[i + 1] = y + dy * r;
    }
    const p = this.foam.geometry.positions;
    const left = row * 4;
    const right = (ROWS + 1 + row) * 4;
    const mix = ease.smoothstep(row / 8);
    const outer = mix * (0.492 + 0.071 * Math.sin(phase));
    const inner =
      ease.smoothstep(row / 4) * (0.305 + 0.072 * Math.cos(0.81 * phase));
    p[left] = x + dx * outer;
    p[left + 1] = y + dy * outer;
    p[left + 2] = x;
    p[left + 3] = y;
    p[right] = inside - dx * inner;
    p[right + 1] = low - dy * inner;
    p[right + 2] = inside;
    p[right + 3] = low;
  }

  /** Water runs up the face from a fixed shoreline before turning through the hook. @hot */
  private rise() {
    const start = SHORE_WIDTH * this.limit;
    const end = this.eyeX - 0.266 * this.span;
    for (let row = 0; row <= FACE; row++) {
      const u = row / FACE;
      const arc = 16 * u * u * (1 - u) * (1 - u);
      const low = this.lane + (this.eyeY - this.lane) * u;
      const x =
        start +
        (end - start) * ease.smoothstep(u) -
        arc * this.span * (0.019 + 0.036 * Math.sin(5 * u + 1.69 * this.time));
      this.cut(row, this.edge, low, x, low);
    }
  }

  /** The two edges converge at the falling tip. This keeps a rolled crest continuous through reversals. @hot */
  private curl() {
    const swing = 1.196 + 0.093 * this.wind + 0.055 * this.charge;
    const close = 0.327 + 0.013 * this.wind;
    for (let row = 1; row <= LIP; row++) {
      const u = row / LIP;
      const fold = ease.smoothstep(u / 0.417);
      const end = ease.smoothstep((u - 0.67) / 0.33);
      const a = Math.PI * (1 + swing * u);
      const c = Math.cos(a);
      const s = Math.sin(a);
      const taper = ease.smoothstep((u - 0.52) / 0.455);
      const rx =
        (this.eyeX - this.edge) * (1 - fold) + close * this.span * fold;
      const inner = this.span * (0.266 - 0.064 * fold - 0.119 * taper);
      const outerY = this.height * (0.32 - 0.091 * taper);
      const innerY = this.height * (0.132 - 0.077 * taper);
      const tipX = 0.186 * this.span;
      const tipY = 0.182 * this.height;
      this.cut(
        FACE + row,
        this.eyeX + c * (rx + (tipX - rx) * end),
        this.eyeY + s * (outerY + (tipY - outerY) * end),
        this.eyeX + c * (inner + (tipX - inner) * end),
        this.eyeY + s * (innerY + (tipY - innerY) * end),
      );
    }
  }

  /** Foam clings to the ridge, then a pair of jets peel off and fall under the lip. @hot */
  private froth() {
    const h = Math.min(this.height, this.limit * 2.1);
    const p = this.flow.geometry.positions;
    for (let i = 0; i < this.spray.length; i++) {
      const cluster = this.spray[i];
      if (!cluster) continue;
      const { cap, jet, row, bias, unit } = cluster;
      const phase = 3.83 * this.time - 0.95 * i;
      const puff = Math.sin(phase);
      const swing = Math.cos(phase);
      const size =
        Math.min(this.limit * 0.198, this.height * 0.161) *
        (bias + 0.106 * puff);
      cap.scale.set(size / unit);
      cap.rotation = jet
        ? 2.667 - 0.21 * puff
        : 0.412 * i - 0.664 + 0.206 * puff;
      cap.x = (p[row] ?? 0) + swing * size * 0.072;
      cap.y = (p[row + 1] ?? 0) + size * 0.21;
      if (jet) {
        const f = (1 - swing) * 0.5;
        cap.x -= size * (0.515 - 0.227 * f);
        cap.y += h * (0.091 * f - 0.032);
      }
    }
  }

  /** Held frames keep their buffers. A real kick pushes only the water on its own side. @hot */
  frame(
    time: number,
    rise: number,
    rush: number,
    open: number,
    push: number,
    clap: WashClap,
  ) {
    this.wall.visible = this.lane > 0;
    if (!this.wall.visible) return;
    if (this.time === time && this.charge === push) return;
    const close = clap.close;
    this.time = time;
    this.charge = push;
    this.wind = (1 - close) * Math.sin(time * 1.107 + this.side * 1.21);
    const shore = this.limit * (0.558 + 0.442 * rush);
    this.span = shore + (this.width * 0.448 - shore) * rush * (1 - open);
    this.span += (this.width * 0.56 - this.span) * close;
    this.height = this.lane * rise;
    this.eyeX = this.span * (0.61 + 0.018 * this.wind - 0.033 * push);
    this.eyeY =
      this.lane -
      this.height *
        (0.428 +
          0.036 * (1 - close) * Math.sin(time * 0.934 + this.side) +
          0.038 * push);
    this.rise();
    this.curl();
    this.froth();
    this.flow.geometry.getBuffer('aPosition').update();
    this.foam.geometry.getBuffer('aPosition').update();
    this.surfer.ride(
      time,
      this.limit,
      this.eyeX,
      this.eyeY,
      this.height,
      push,
      clap,
    );
  }
}
