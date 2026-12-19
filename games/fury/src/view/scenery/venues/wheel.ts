import type { VenueImpact } from './response';
import type { Container, Texture } from 'pixi.js';
import { paintCycle } from '../paint-grid';
import { ventImpulse } from '../vents/marks';
import { PierMechanism, type PierPiece } from './pieces';

const TURN = Math.PI * 2;
const LAP = 15.72;
const HANGERS = [0.52, 1.73, 2.52, 3.16, 3.7, 4.27, 4.8, 5.44, 6.2];
const RAIL: PierPiece = [36, 505, 110, 6, 55, 3];
const LAMPS: PierPiece = [0, 506, 24, 12, 12, 6];
const DISC: PierPiece = [550, 0, 220, 228, 109, 115];
const CAR: PierPiece = [780, 0, 104, 146, 43, 61];
const LID: PierPiece = [780, 150, 104, 146, 17, 64];
const EYE: PierPiece = [212, 506, 64, 64, 32, 32];
const BOX: PierPiece = [550, 234, 224, 98, 112, 52];
const BACK = 48;
const INSIDE = 32;
const RIM = 64;
const TRUSS = 1 + BACK + INSIDE;
const FRONT = TRUSS + HANGERS.length * 5;
const DRIVE = FRONT + RIM;
const CHAIR = DRIVE + 5;

function machine() {
  const parts: PierPiece[] = [[0, 0, 544, 496, 0, 0]];
  for (let j = 1; j < FRONT; j++) parts.push(RAIL);
  for (let j = 0; j < RIM; j++) parts.push(LAMPS);
  parts.push(
    [550, 338, 143, 242, 0, 0],
    [702, 338, 160, 242, 0, 0],
    DISC,
    DISC,
    [156, 505, 38, 38, 19, 18],
  );
  for (let j = 0; j < HANGERS.length; j++) {
    parts.push(RAIL, RAIL, j === 1 ? BOX : CAR, EYE, EYE, LID);
  }
  return parts;
}

// Project the slightly tilted hoop behind the nearer brass drive shaft.
function xRim(c: number, s: number) {
  return 264 * c + 9 * s;
}
function yRim(c: number, s: number) {
  return 236 * s - 29 * c;
}

function spin(seconds: number) {
  const age = paintCycle(seconds / LAP) * LAP;
  return (TURN * seconds) / LAP - 0.27 * ventImpulse(age, 0.97, 1.49, 2.42);
}

/** The open coffin jams the drive. All the other cars swing past their stops. */
export class CoffinWheel {
  private readonly wheel: PierMechanism;

  constructor(view: Container, sheet: Texture) {
    this.wheel = new PierMechanism(view, sheet, 'wheel', machine());
    this.wheel.pose(0, 600, 40, 0, 1.25);
    this.wheel.pose(DRIVE, 723, 420);
    this.wheel.pose(DRIVE + 1, 943, 420);
    this.wheel.pose(DRIVE + 4, 905, 366);
  }

  /** @hot */
  frame(t: number, lane: number, impact: VenueImpact) {
    const age = paintCycle(t / LAP) * LAP;
    const jam =
      spin(Math.max(0, t - impact.elapsed)) +
      0.195 +
      0.181 * impact.winding +
      0.073 * impact.steps;
    const angle = impact.blend(spin(t), jam) + 0.042 * impact.sway;
    const bottom = Math.min(1, Math.max(0.8, (lane - 435) / 251));
    this.ring(1, BACK, angle, 967, 349, 0.961, 4.5);
    this.ring(1 + BACK, INSIDE, angle, 938, 352, 0.844, 2.5);
    this.ring(FRONT, RIM, angle, 936, 353, 1, 12);
    this.reel(angle);
    for (let j = 0; j < HANGERS.length; j++) {
      const phase = angle + (HANGERS[j] ?? 0);
      const c = Math.cos(phase);
      const s = Math.sin(phase);
      const x = 936 + xRim(c, s);
      const y = 353 + yRim(c, s);
      this.stays(j, phase, x, y);
      this.ride(j, phase, x, y, age, bottom, impact);
    }
  }

  /** @hot */
  private ring(
    start: number,
    n: number,
    angle: number,
    cx: number,
    cy: number,
    radius: number,
    width: number,
  ) {
    const stepC = Math.cos(TURN / n);
    const stepS = Math.sin(TURN / n);
    let c = Math.cos(angle);
    let s = Math.sin(angle);
    let x = cx + radius * xRim(c, s);
    let y = cy + radius * yRim(c, s);
    for (let j = 1; j <= n; j++) {
      const old = c;
      c = old * stepC - s * stepS;
      s = s * stepC + old * stepS;
      const nextX = cx + radius * xRim(c, s);
      const nextY = cy + radius * yRim(c, s);
      this.wheel.brace(start + j - 1, x, y, nextX, nextY, width);
      x = nextX;
      y = nextY;
    }
  }

  /** @hot */
  private stays(j: number, a: number, x: number, y: number) {
    const at = TRUSS + j * 5;
    const backX = 967 + 0.961 * (x - 936);
    const backY = 349 + 0.961 * (y - 353);
    const diagonal = a - 0.4;
    const nextX = 938 + 0.844 * xRim(Math.cos(diagonal), Math.sin(diagonal));
    const nextY = 352 + 0.844 * yRim(Math.cos(diagonal), Math.sin(diagonal));
    this.wheel.brace(at, 955, 356, backX, backY, 3);
    this.wheel.brace(at + 1, backX, backY, x, y, 5);
    this.wheel.brace(at + 2, backX, backY, nextX, nextY, 2.4);
    this.wheel.brace(
      at + 3,
      x,
      y,
      895 + 76 * Math.sin(a),
      364 - 74 * Math.cos(a),
      3.4,
    );
    this.wheel.brace(at + 4, x, y, 905, 365, 5.3);
  }

  /** Counter the foreshortening already baked into the painting before
   * projecting the revolving film reel back onto its spindle.
   * @hot
   */
  private reel(a: number) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    this.wheel.place(
      DRIVE + 2,
      928,
      366,
      c - 0.1 * s,
      1.09 * s,
      -0.925 * s,
      c + 0.1 * s,
    );
    this.wheel.place(
      DRIVE + 3,
      905,
      365,
      c - 0.1 * s,
      1.09 * s,
      -0.925 * s,
      c + 0.1 * s,
    );
  }

  /** @hot */
  private ride(
    j: number,
    a: number,
    x: number,
    y: number,
    age: number,
    bottom: number,
    impact: VenueImpact,
  ) {
    const at = CHAIR + 6 * j;
    const dt = age - 0.94 - 0.057 * Math.abs(j - 1);
    const swing = Math.sin(8.15 * dt) * ventImpulse(dt, 0, 0.24, 2.02);
    const scale = (0.884 + 0.108 * Math.cos(a)) * bottom;
    const sway = 0.258 * swing * (1 - impact.hold) + 0.16 * impact.sway;
    const lean =
      0.052 * Math.sin(8 * a + 0.4 * j) + 0.061 * Math.sin(3 * a) + sway;
    const c = Math.cos(lean);
    const s = Math.sin(lean);
    const open = j === 1;
    const rx = x - 8 - 46 * s;
    const ry = y + (open ? -14 : 6) - 46 * (1 - c);
    const span = open ? 66 : 19;
    const height = open ? 25 : 36;
    this.wheel.brace(
      at,
      x,
      y,
      rx - span * c + height * s,
      ry - span * s - height * c,
      4,
    );
    this.wheel.brace(
      at + 1,
      x,
      y,
      rx + span * c + height * s,
      ry + span * s - height * c,
      4,
    );
    const blink = ventImpulse(dt, 0.79, 0.89, 1.02);
    const lid = 1 - 0.9 * Math.max(blink, 0.77 * impact.hit);
    const roll =
      Math.sin(3 * a + 0.18 * j + 1.5 * Math.sin((8 * TURN * age) / LAP)) -
      0.8 +
      1.7 * sway;
    if (open) {
      this.wheel.pose(at + 2, rx, ry, 0.78 * lean, bottom);
      const peek = impact.blend(ventImpulse(dt, -0.48, 0.37, 2.33), 1);
      this.wheel.eyes(
        at + 2,
        106 + 13 * roll,
        39 - 7 * peek,
        14,
        30 * peek,
        lid,
        roll,
      );
      return;
    }
    this.wheel.pose(at + 2, rx, ry, lean, scale);
    const slam = ventImpulse(dt, 0.21, 0.79, 1.02);
    const bounce = 0.12 * ventImpulse(dt, 1.02, 1.11, 1.24);
    const broken = Math.min(1, Math.max(0, 2 + impact.steps - j));
    const crack = impact.blend(
      (j === 2 || j === 3 ? 1.06 : 0.26) * slam + bounce,
      broken * (1.18 + 0.11 * Math.sin((20 * TURN * age) / LAP + j)) +
        0.17 * impact.hit,
    );
    const show = Math.min(1, Math.max(0, (crack - 0.69) * 3.1));
    this.wheel.eyes(at + 2, 37, 63 + 6 * sway, 8.3, 17 * show, lid, roll);
    this.wheel.pose(
      at + 5,
      rx + (-26 * c - 3 * s) * scale,
      ry + (-26 * s + 3 * c) * scale,
      lean + 0.062 * crack,
      scale * Math.cos(crack),
      scale,
    );
  }
}
