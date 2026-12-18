import type { Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { paintCycle, paintGrid, type PaintSource } from './paint-grid';

const PERIOD = 6.13;
const LIP = 1.94;
const FLIGHT = 0.8;
const POOL = 596;
const EDGE = 784;
const EXIT = 575;
const WIDE = 4;
const HIGH = 7;
const SPLASH = 14;

// Surface contacts on the pink flume. Turning the tube stern first through
// the hairpin lets it catch the second bank on the way down.
const RUN = [
  // seconds, x, y, velocities, bank, squash
  [0, 818, 418, -110, 20, -0.14, 1],
  [0.24, 781, 431, -126, 74, -0.42, 1.06],
  [0.38, 773, 445, 0, 80, -0.61, 0.81],
  [0.52, 790, 457, 178, 32, 0.2, 1.09],
  [0.73, 829, 466, 161, 33, 0.16, 1],
  [0.87, 849, 473, 105, 52, 0.36, 0.87],
  [1.03, 857, 485, 59, 65, 0.42, 1.04],
  [1.18, 874, 497, 106, 81, 0.21, 0.98],
  [1.29, 881, 510, 0, 101, -0.08, 0.79],
  [1.41, 866, 521, -183, 76, -0.57, 1.14],
  [1.69, 810, 543, -172, 79, -0.28, 1],
  [1.82, 792, 556, -94, 97, -0.28, 0.97],
  [LIP, EDGE, EXIT, -31, 157, 0.09, 0.69],
] as const;

/** Project the lip along the flume, easing to level where it turns towards us.
 * @hot
 */
function slopeOf(p: (typeof RUN)[number]) {
  return (p[3] * p[4]) / (p[3] * p[3] + 110 * 110);
}

function tubeMesh(ring: Texture) {
  const mesh = paintGrid(ring, 'lifering', WIDE, HIGH, 1, 0.91);
  const uv = mesh.geometry.uvs;
  let i = 0;
  for (let y = 0; y <= HIGH; y++) {
    for (let x = 0; x <= WIDE; x++) {
      uv[i++] = x / WIDE;
      uv[i++] = y / HIGH;
    }
  }
  return mesh;
}

function crownMesh(art: PaintSource) {
  const mesh = paintGrid(art.picture, 'splashdown', 1, 4, SPLASH, 0.84);
  const uv = mesh.geometry.uvs;
  for (let i = 0; i < uv.length; i += 2) {
    uv[i] = (432 + (i % 4) * 3) / art.width;
    uv[i + 1] = (625 + Math.floor((i % 20) / 4) * 1.9) / art.height;
  }
  return mesh;
}

const FIN = [0, 0.7, 1, 0.8, 0] as const;

/** @hot */
function foamJet(
  points: Float32Array,
  j: number,
  ox: number,
  oy: number,
  t: number,
  lane: number,
) {
  const side = j % 2 === 0 ? -1 : 1;
  const seed = paintCycle(0.65 * j + 0.5);
  const launch = t < LIP + FLIGHT;
  const impact = t - LIP - (launch ? 0 : FLIGHT);
  const bank = t < LIP;
  const hop = launch && !bank;
  const stroke = hop ? 0.53 : 1;
  const age = bank
    ? paintCycle(t * 4.8 + seed)
    : ease.linear((impact - j * 0.007) / (stroke * (0.34 + 0.28 * seed)));
  const height = bank ? 4 + seed * 5 : stroke * (21 + seed * 38);
  const x = ox + side * (bank ? 10 + 14 * age : stroke * (23 + j * 2.7) * age);
  const y = oy - height * 4 * age * (1 - age) + (hop ? 10 * age : 0);
  const wet = ease.linear((lane - y - 2) / 18);
  const w = (bank ? 2.05 : 6.1) * wet * ease.linear(6 * age) * (1 - age);
  plume(points, j * 20, x, y, w, side * w * 2.5, w * 8 * (age - 0.5), lane);
}

/** The sheet tears into droplets as it clears the lip.
 * @hot
 */
function plume(
  points: Float32Array,
  i: number,
  x: number,
  y: number,
  width: number,
  dx: number,
  dy: number,
  lane: number,
) {
  const normal = width / Math.sqrt(dx * dx + dy * dy + 0.0001);
  let q = -0.75;
  for (const k of FIN) {
    const px = x + dx * q;
    const py = y + dy * q;
    points[i++] = px - dy * k * normal;
    points[i++] = Math.min(lane, py + dx * k * normal);
    points[i++] = px + dy * k * normal;
    points[i++] = Math.min(lane, py - dx * k * normal);
    q += 0.25;
  }
}

/** A lifering banks and compresses, bucks its head, then hits the pool beak first. */
export class WaterTube {
  readonly rider;
  readonly crown;
  private x = 0;
  private y = 0;
  private bank = 0;
  private squash = 1;
  private size = 0;
  private clip = 0;
  private slope = 0;

  constructor(art: PaintSource, ring: Texture) {
    this.rider = tubeMesh(ring);
    this.crown = crownMesh(art);
  }

  /** Hermite segments preserve the speed and heading through each switchback.
   * @hot
   */
  private slide(t: number) {
    let a: (typeof RUN)[number] = RUN[0];
    for (const b of RUN) {
      if (t >= b[0]) {
        a = b;
        continue;
      }
      const dt = b[0] - a[0];
      const u = (t - a[0]) / dt;
      const h = ease.smoothstep(u);
      const v = u * (1 - u) * dt;
      this.x = a[1] + h * (b[1] - a[1]) + v * ((1 - u) * a[3] - u * b[3]);
      this.y = a[2] + h * (b[2] - a[2]) + v * ((1 - u) * a[4] - u * b[4]);
      this.slope = (1 - h) * slopeOf(a) + h * slopeOf(b);
      this.bank = a[5] + h * (b[5] - a[5]);
      this.squash = a[6] + h * (b[6] - a[6]);
      break;
    }
    this.size = 37 + (11 * t) / LIP;
    this.clip = this.y + 1;
    this.slope *= ease.smoothstep((LIP - t) / 0.12);
    this.y -= 0.18 * this.size * this.squash;
  }

  /** @hot */
  private plunge(age: number, target: number, turns: number) {
    const u = ease.linear(age / FLIGHT);
    const sink = Math.max(0, age - FLIGHT);
    const hit = ease.outQuad(sink / 0.14);
    const ripple = Math.sin(19 * sink) * (1 - ease.linear(sink / 0.52));
    this.x = EDGE + (target - EDGE) * u - 6 * hit;
    this.y =
      EXIT -
      6 -
      327 * u * (1 - u) +
      hit * 27 +
      5 * ripple +
      36 * ease.inQuad(sink / 0.48);
    this.bank = 0.09 - (turns * Math.PI + 0.09) * u - 0.44 * ripple;
    this.squash =
      0.69 +
      0.31 * ease.outQuad(u * 9) +
      0.13 * Math.sin(9 * u) -
      0.29 * ripple;
    this.size = 48 + 8 * u;
    this.clip = Math.min(POOL, EXIT + 1 + 52 * ease.outQuad(u * 8));
    this.slope = 0;
  }

  /** The head trails the neck. Collapse vertices below the waterline into the seam.
   * @hot
   */
  private bend(time: number, lane: number) {
    const points = this.rider.geometry.positions;
    const c = Math.cos(this.bank);
    const s = Math.sin(this.bank);
    const lag =
      -5 * Math.sin(7.2 * time) - (4 * this.bank) / (1 + this.bank * this.bank);
    const width = this.size * (1.45 - 0.45 * this.squash);

    let i = 0;
    for (let row = 0; row <= HIGH; row++) {
      const v = row / HIGH;
      const neck = ease.inQuad(1 - v * 1.9);
      const y = (v - 0.68) * this.size * this.squash;
      for (let col = 0; col <= WIDE; col++) {
        const x = (col / WIDE - 0.5) * width + lag * neck;
        const along = c * x - s * y;
        const line = this.clip + along * this.slope;
        points[i++] = this.x + along;
        points[i++] = Math.min(lane, line, this.y + s * x + c * y);
      }
    }
  }

  /** Catch a short bow wave on each bank and throw a taller fan on landing.
   * @hot
   */
  private spray(t: number, target: number, lane: number) {
    const points = this.crown.geometry.positions;
    const launch = t >= LIP && t < LIP + FLIGHT;
    const ox = launch ? EDGE : t < LIP ? this.x : target;
    const oy = launch ? EXIT : t < LIP ? this.clip : POOL;
    let start = 0;
    if (t < LIP) {
      const wet = ease.linear((LIP - t) / 0.05);
      plume(points, 0, ox, oy - 1, 1.55 * wet, 34, 34 * this.slope, lane);
      plume(points, 20, ox, oy - 1, 1.55 * wet, -34, -34 * this.slope, lane);
      start = 2;
    }
    for (let j = start; j < SPLASH; j++) foamJet(points, j, ox, oy, t, lane);
  }

  /** @hot */
  frame(time: number, lane: number) {
    const lap = Math.floor(time / PERIOD);
    const t = time - lap * PERIOD;
    const splash = LIP + FLIGHT;
    this.rider.visible = t < splash + 0.58;
    this.crown.visible = t < LIP + 0.4 || (t >= splash && t < splash + 0.76);
    if (t >= splash + 0.76) return;
    const spare = lap % 3 === 2;
    const target = spare ? 701 : 724;
    if (t < LIP) this.slide(t);
    else this.plunge(t - LIP, target, spare ? 5 : 3);
    this.rider.alpha = 0.83 * ease.smoothstep(t / 0.2);
    this.crown.alpha = 0.84 * ease.smoothstep(t / 0.17);
    if (this.rider.visible) this.bend(t, lane);
    if (this.crown.visible) this.spray(t, target, lane);
  }
}
