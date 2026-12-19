import type { VenueImpact } from './response';
import type { Container, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { paintCycle } from '../paint-grid';
import { ventImpulse } from '../vents/marks';
import { PierMechanism, type PierPiece } from './pieces';

const PEARL: PierPiece = [184, 80, 90, 99, 45, 51];
const EYE: PierPiece = [418, 88, 64, 64, 32, 32];
const MACHINE: readonly PierPiece[] = [
  [0, 0, 176, 214, 0, 0],
  [310, 82, 96, 86, 0, 0],
  [300, 72, 5, 17, 2.5, 8.5],
  [300, 0, 30, 63, 15, 5],
  [184, 0, 108, 70, 44, 39],
  [336, 0, 60, 74, 31, 33],
  PEARL,
  EYE,
  EYE,
  [400, 0, 44, 70, 32, 9],
  [448, 0, 44, 70, 12, 9],
  [335, 179, 164, 93, 0, 0],
  PEARL,
  EYE,
  EYE,
  [178, 187, 148, 92, 0, 0],
  [0, 218, 166, 60, 0, 0],
];
const CYCLE = 7.32;

function glide(age: number, start: number, end: number) {
  return ease.smoothstep((age - start) / (end - start));
}

// The carriage travels on the inner curve of the painted rail.
function travel(t: number) {
  return (
    862 +
    96 * glide(t, 0.13, 0.98) +
    37 * glide(t, 3.95, 4.72) -
    133 * glide(t, 5.26, 6.29)
  );
}

function hinge(t: number) {
  return (
    425 +
    20 * glide(t, 0.86, 1.3) -
    30 * ventImpulse(t, 0, 0.55, 1.29) -
    55 * glide(t, 1.48, 1.95) +
    55 * glide(t, 2.58, 3.06) -
    62 * glide(t, 3.43, 3.96) +
    42 * glide(t, 6.16, 6.77)
  );
}

function swing(t: number) {
  return (
    0.13 * ventImpulse(t, 0.06, 0.36, 0.74) -
    0.11 * ventImpulse(t, 0.71, 0.91, 1.21) +
    0.082 * ventImpulse(t, 3.95, 4.22, 4.47) -
    0.066 * ventImpulse(t, 4.46, 4.65, 4.95) -
    0.17 * ventImpulse(t, 5.25, 5.6, 5.92) +
    0.16 * ventImpulse(t, 5.92, 6.25, 6.75) -
    0.05 * ventImpulse(t, 6.75, 6.94, 7.27)
  );
}

function spread(t: number) {
  return (
    0.31 * glide(t, 0.36, 0.88) -
    0.44 * glide(t, 1.24, 1.46) +
    0.49 * glide(t, 2.04, 2.2) -
    0.51 * glide(t, 3.07, 3.32) +
    0.52 * glide(t, 4.86, 5.04) -
    0.37 * glide(t, 5.67, 6.36)
  );
}

// The gearbox locks at the top of the lift, then ratchets the payout
// forward and backward instead of ever letting the prize leave the machine.
function payout(t: number, impact: VenueImpact) {
  if (impact.elapsed < 0) return paintCycle(t / CYCLE) * CYCLE;
  const when = paintCycle(Math.max(0, t - impact.elapsed) / CYCLE) * CYCLE;
  const nearest = 4.62 + Math.round((when - 4.62) / CYCLE) * CYCLE;
  const teeth = 4 - Math.abs(4 - (impact.steps % 8));
  const turn =
    (nearest - when) * ease.smoothstep(impact.elapsed / 0.83) + teeth * 0.339;
  return paintCycle((when + turn) / CYCLE) * CYCLE;
}

/** A rigged claw drops the prize once, then the brass chute swallows it back. */
export class EggClaw {
  private readonly arm: PierMechanism;

  constructor(view: Container, sheet: Texture) {
    this.arm = new PierMechanism(view, sheet, 'claw', MACHINE);
    this.arm.pose(0, 762, 278);
    this.arm.pose(1, 909, 444);
    this.arm.pose(15, 920, 535);
    this.arm.pose(16, 907, 629);
  }

  /** @hot */
  frame(time: number, _lane: number, impact: VenueImpact) {
    const t = payout(time, impact);
    const recoil = impact.sway * Math.sin(4 * (4.94 - t));
    const x = travel(t) + 16 * recoil;
    const y = hinge(t) - 8 * recoil;
    const tilt = swing(t) + 0.14 * recoil;
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    const carriage = 333 - 0.086 * (x - 862);
    const wrist = x - (y - carriage - 21) * s;
    const angle = spread(t);
    this.arm.brace(
      2,
      wrist + 18 * c + 16 * s,
      y + 18 * s - 16 * c,
      x + 32,
      carriage,
      2.8,
    );
    this.arm.pose(3, x, carriage + 20, tilt, 1, (y - carriage - 36) / 54);
    this.arm.pose(4, x, carriage);
    this.arm.pose(5, wrist, y, tilt);
    this.arm.pose(9, wrist - 22 * c, y - 22 * s, tilt + angle);
    this.arm.pose(10, wrist + 22 * c, y + 22 * s, tilt - angle);
    this.prize(t, wrist - 43 * s, y + 43 * c, tilt);
    const bump =
      ventImpulse(t, 2.39, 2.46, 2.73) + ventImpulse(t, 5.17, 5.26, 5.48);
    this.arm.pose(11, 870, 474 + 3 * bump, 0, 1, 1 - 0.032 * bump);
    this.chute(t, impact);
    const caught =
      glide(t, 1.22, 1.75) -
      glide(t, 2.19, 2.6) +
      glide(t, 3.17, 3.69) -
      glide(t, 5.04, 5.28);
    const blink =
      ventImpulse(t, 1.91, 2.01, 2.13) + ventImpulse(t, 4.06, 4.17, 4.23);
    const panic = Math.max(blink, 0.68 * impact.hit);
    this.arm.eyes(
      6,
      45,
      46,
      9,
      19 * caught,
      1 - 0.88 * panic,
      1.65 * Math.sin(3.87 * time) + impact.sway,
    );
    this.arm.eyes(12, 45, 46, 9, 19, 1 - 0.51 * impact.hit, 2.04 + impact.sway);
  }

  /** The first drop ends in two progressively smaller rebounds against the pile.
   * @hot
   */
  private prize(t: number, x: number, y: number, tilt: number) {
    if (t < 1.25) {
      this.arm.pose(6, 958, 488, 0, 0.91);
    } else if (t > 2.1 && t < 3.4) {
      const dt = Math.min(1, (t - 2.1) / 0.34);
      const bounce =
        ventImpulse(t, 2.44, 2.52, 2.68) +
        0.23 * ventImpulse(t, 2.68, 2.74, 2.81);
      this.arm.pose(
        6,
        958 - 5 * bounce,
        433 + 55 * dt * dt - 12 * bounce,
        -0.48 * bounce,
        0.91,
      );
    } else if (t > 4.94) {
      this.returnTrip(t);
    } else {
      this.arm.pose(6, x, y, tilt, 0.91);
    }
  }

  /** @hot */
  private returnTrip(t: number) {
    if (t < 5.42) {
      const fall = (t - 4.94) / 0.48;
      this.arm.pose(
        6,
        995,
        426 + 101 * fall * fall,
        0.8 * fall,
        0.91 * (1 - glide(t, 5.24, 5.42)),
      );
      return;
    }
    const lift = glide(t, 6.56, 7.16);
    this.arm.pose(
      6,
      958,
      532 - 44 * lift - 5 * ventImpulse(t, 6.93, 7.12, 7.29),
      1.76 * (1 - lift),
      0.91 * glide(t, 6.55, 6.77),
    );
  }

  /** @hot */
  private chute(t: number, impact: VenueImpact) {
    const advance = glide(t, 5.36, 5.97);
    const retreat = glide(t, 6.09, 6.53);
    const bounce = ventImpulse(t, 5.97, 6.03, 6.117);
    const z = advance - retreat;
    const radius = (0.631 + 0.083 * impact.weight) * z;
    this.arm.pose(
      12,
      1007 - 29 * z,
      597 + 53 * z - 8 * bounce,
      -3.45 * z,
      radius * (1 + 0.05 * bounce),
      radius * (1 - 0.05 * bounce),
    );
  }
}
