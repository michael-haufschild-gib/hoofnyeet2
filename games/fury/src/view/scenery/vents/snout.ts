import type { PaintSource } from '../paint-grid';
import { cutPanels, ventImpulse } from './marks';

const FACE = [[780, 279, 994, 449]] as const;
const EYE = [[989, 261, 1080, 352]] as const;
const EARS = [
  [696, 246, 790, 380],
  [1083, 209, 1254, 386],
] as const;

const TWITCH = 8;
const LID = 12;
const WIDE = 17;
const HIGH = 14;

/** Let the tips lag behind the start of the snort.
 * @hot
 */
function flap(
  points: Float32Array,
  at: number,
  box: (typeof EARS)[number],
  time: number,
  age: number,
  side: number,
) {
  const [left, top, right, bottom] = box;
  for (let col = 0; col <= TWITCH; col++) {
    const u = (col * 2) / TWITCH - 1;
    const t = age - 0.07 * (1 + side * u);
    const rise = ventImpulse(t, -0.84, -0.07, 0.18);
    const flick = ventImpulse(t, 0.02, 0.17, 0.39);
    const rebound = ventImpulse(t, 0.28, 0.46, 0.8);
    const pull = 16 * rise - 23 * flick + 12 * rebound;
    const bob = Math.sin(3 * time - 1.21 * u + side) * 3;
    const swing = (1 - u * u) * (0.82 + 0.49 * u * side);
    for (let row = 0; row <= TWITCH; row++) {
      const i = at + 2 * (col + row * (TWITCH + 1));
      const v = (row * 2) / TWITCH - 1;
      const gain = swing * (1 - v * v);
      const x = left + ((right - left) * col) / TWITCH;
      const y = top + ((bottom - top) * row) / TWITCH;
      points[i] = x + gain * side * (bob - 0.3 * pull);
      points[i + 1] = y + gain * (bob - pull);
    }
  }
  return at + (TWITCH + 1) * (TWITCH + 1) * 2;
}

/** The dark line of the painted lid stretches into a slit, then clamps shut.
 * @hot
 */
function squint(points: Float32Array, time: number, age: number) {
  const inhale = ventImpulse(age, -0.86, -0.22, 0.01);
  const close = ventImpulse(age, -0.14, 0.04, 0.26);
  const peek = ventImpulse(age, 0.25, 0.64, 1.26);
  const lift = 7.9 * inhale - 3.2 * close + 3.8 * peek;
  const brow = 1.5 * Math.sin(3.1 * time) + 3 * close - 5 * inhale;
  const [left, top, right, bottom] = EYE[0];
  let i = 0;
  for (let row = 0; row <= LID; row++) {
    const y = top + ((bottom - top) * row) / LID;
    const cross = (row * 2) / LID - 1;
    for (let col = 0; col <= LID; col++) {
      const x = left + ((right - left) * col) / LID;
      const dx = x - 1023;
      const slit = 305 + 0.0075 * dx * dx + 0.085 * dx;
      const edge = (col * 2) / LID - 1;
      const pin = (1 - edge * edge) * (1 - cross * cross);
      const lid = Math.max(-1, Math.min(1, (y - slit) / 4));
      points[i++] = x;
      points[i++] = y + pin * (brow + lift * lid);
    }
  }
}

/** Both nostrils and the glowing runnels leaving them use the same surface map.
 * @hot
 */
function muzzle(
  points: Float32Array,
  at: number,
  x: number,
  y: number,
  press: number,
  flare: number,
  shear: number,
) {
  const left = x < 877;
  const gap = left ? x - 846 : x - 908;
  const rim = Math.min(1, (x - 780) / 44, (994 - x) / 52);
  const depth = Math.min(1, (y - 279) / 41, (449 - y) / 64);
  const snort = Math.max(0, 1 - (gap * gap) / 900);
  const contour = snort * flare;
  const lift = rim * depth;
  points[at] = x + lift * (shear + gap * 0.32 * contour);
  points[at + 1] = y + lift * (press + (y - 333) * 0.148 * contour);
}

/** Sample the actual triangle that carries the lava at the nostril.
 * Straight-line interpolation between columns preserves contact at maximum flare.
 * @hot
 */
function outlet(
  points: Float32Array,
  vents: Float32Array,
  at: number,
  x: number,
  y: number,
) {
  const [left, top, right, bottom] = FACE[0];
  const gx = ((x - left) * WIDE) / (right - left);
  const gy = ((y - top) * HIGH) / (bottom - top);
  const col = Math.floor(gx);
  const row = Math.floor(gy);
  const reverse = gx - col + gy - row > 1;
  const stride = WIDE + 1;
  const corner = col + row * stride + (reverse ? stride + 1 : 0);
  const xStep = reverse ? -1 : 1;
  const u = reverse ? col + 1 - gx : gx - col;
  const v = reverse ? row + 1 - gy : gy - row;
  for (let axis = 0; axis < 2; axis++) {
    const i = 2 * corner + axis;
    const base = points[i] ?? 0;
    const dx = (points[i + 2 * xStep] ?? base) - base;
    const dy = (points[i + 2 * xStep * stride] ?? base) - base;
    vents[at + axis] = base + u * dx + v * dy;
  }
}

/** Stone ears and eyebrow telegraph each eruption before the hot nose blows. */
export class BoarMuzzle {
  readonly snout;
  readonly ears;
  readonly eyelid;
  readonly vents = new Float32Array(4);

  constructor(art: PaintSource) {
    this.snout = cutPanels(art, 'snout', WIDE, HIGH, FACE);
    this.ears = cutPanels(art, 'ears', TWITCH, TWITCH, EARS);
    this.eyelid = cutPanels(art, 'eyelid', LID, LID, EYE);
  }

  /** @hot */
  frame(time: number, age: number, force: number) {
    const inhale = ventImpulse(age, -0.94, -0.13, 0.07);
    const sneeze = force * ventImpulse(age, -0.048, 0.102, 0.44);
    const settle = ventImpulse(age, 0.24, 0.43, 0.83);
    const idle = Math.sin(2.93 * time);
    const flare = 0.14 * idle + inhale - 0.74 * sneeze + 0.18 * settle;
    const press = 2 * idle - 8 * inhale + 14.6 * sneeze - 6 * settle;
    const shear = 1.6 * Math.sin(2.1 * time) - 11 * sneeze + 6 * settle;
    const { positions, uvs } = this.snout.geometry;
    for (let i = 0; i < positions.length; i += 2) {
      const x = (uvs[i] ?? 0) * 1368;
      const y = (uvs[i + 1] ?? 0) * 912;
      muzzle(positions, i, x, y, press, flare, shear);
    }
    outlet(positions, this.vents, 0, 848, 356);
    outlet(positions, this.vents, 2, 907, 350);
    const ears = this.ears.geometry.positions;
    const end = flap(ears, 0, EARS[0], time, age + 0.06, -1);
    flap(ears, end, EARS[1], time, age, 1);
    squint(this.eyelid.geometry.positions, time, age);
  }
}
