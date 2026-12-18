import { ease } from '../../../../../packages/core/src/index';
import {
  attachmentAt,
  channelAt,
  type Pose,
  type Rig,
  slotAt,
} from '../../../../../packages/rig/src/index';
import { PONY_BODY_Y } from '../../rigs/pony';
import { DETONATION_TICKS } from '../../sim/combat/detonation';
import type { FuryState, Side } from '../../sim/types/types';

const TAKEOFF = 8;
const APEX = 58;
const OPEN = DETONATION_TICKS - 15;
const LAND = DETONATION_TICKS;
const LEGS = ['backLeg1', 'backLeg2', 'frontLeg1', 'frontLeg2'] as const;

/** Launch hard, hang a moment at the top, then gain speed all the way into the dirt. */
function altitude(tick: number) {
  if (tick < APEX) return ease.outQuad((tick - TAKEOFF) / (APEX - TAKEOFF));
  return 1 - ease.inCubic((tick - APEX) / (LAND - APEX));
}

/** The second turn unwinds fast enough to leave a clear silhouette for the dive. */
function cartwheel(tick: number) {
  const t = ease.linear((tick - TAKEOFF - 2) / (OPEN - TAKEOFF - 2));
  return Math.PI * 4 * (t - Math.sin(2 * Math.PI * t) * 0.09);
}

/** A kick still owns each shoe. This layer pulls in the knees between contacts. */
export class Somersault {
  private readonly hip: number;
  private readonly turn: number;
  private readonly rise: number;
  private readonly width: number;
  private readonly height: number;
  private readonly neck: number;
  private readonly tail: number;
  private readonly head: number;
  private readonly eyes: readonly number[];
  private readonly knees: readonly number[];
  private readonly slots: readonly number[];
  private readonly bent: number;
  private end = -LAND;

  constructor(rig: Rig) {
    this.hip = channelAt(rig, 'body', 'x');
    this.turn = channelAt(rig, 'body', 'rotate');
    this.rise = channelAt(rig, 'body', 'y');
    this.width = channelAt(rig, 'body', 'scaleX');
    this.height = channelAt(rig, 'body', 'scaleY');
    this.neck = channelAt(rig, 'head', 'rotate');
    this.tail = channelAt(rig, 'tail', 'rotate');
    this.head = slotAt(rig, 'head');
    this.eyes = ['strain', 'roar', 'cackle', 'feral', 'aghast', 'spiral'].map(
      (name) => attachmentAt(rig, 'face:' + name),
    );
    this.knees = LEGS.map((name) => channelAt(rig, name, 'rotate'));
    this.slots = LEGS.map((name) => slotAt(rig, name));
    this.bent = attachmentAt(rig, 'bentLeg');
  }

  /** Sample directly at the last simulated tick, even when several poses were skipped. @hot */
  pose(s: FuryState, p: Pose, facing: Side) {
    const start = s.meter.detonationTick;
    if (start !== undefined) this.end = start + LAND;
    const after = s.step - this.end;
    if (start === undefined && (after < 0 || after >= 26)) {
      this.end = -LAND;
      return;
    }
    if (s.phase !== 'wave' && s.phase !== 'lull') return;
    const tick = after + LAND;
    const weight =
      ease.outQuad((tick + 1) / 5) * (1 - ease.smoothstep((after - 4) / 22));
    const squeeze = compression(tick);
    this.orbit(p, tick, facing, weight, squeeze);
    this.tuck(p, tick, weight);
    if (after <= 6) p.attachment[this.head] = this.eyes[expression(tick)] ?? 0;
  }

  /** Mirroring the entire pose must not reverse spin each time a player changes sides. @hot */
  private orbit(
    p: Pose,
    tick: number,
    facing: Side,
    weight: number,
    squeeze: number,
  ) {
    const m = p.local;
    const up = altitude(tick);
    const x = (m[this.hip] ?? 0) * (1 - weight);
    const y = (m[this.rise] ?? 0) * (1 - weight);
    const lean = (m[this.turn] ?? 0) * (1 - weight);
    const drive =
      ease.smoothstep((tick - OPEN + 4) / 12) *
      (1 - ease.inQuad((tick - OPEN - 4) / 11));
    m[this.hip] = x + facing * 11 * Math.sin((2 * Math.PI * tick) / LAND) * up;
    m[this.rise] = y + weight * (PONY_BODY_Y - up * 166 + 16 * squeeze);
    m[this.turn] =
      lean + facing * cartwheel(tick) + 0.2 * squeeze - 0.5 * drive;
    m[this.width] = (m[this.width] ?? 1) * (1 + 0.26 * squeeze - 0.08 * drive);
    m[this.height] =
      (m[this.height] ?? 1) * (1 - 0.31 * squeeze + 0.12 * drive);
    m[this.neck] =
      (m[this.neck] ?? 0) * (1 - weight) +
      weight * (0.32 * up - 0.56 * squeeze + drive * 0.78);
    m[this.tail] =
      (m[this.tail] ?? 0) * (1 - weight) +
      up * (0.58 + 0.6 * Math.sin(tick * 0.19));
  }

  private tuck(p: Pose, tick: number, weight: number) {
    const wound =
      ease.outQuad((tick - TAKEOFF) / 17) *
      (1 - ease.smoothstep((tick - OPEN + 8) / 15));
    const wave = 0.22 * Math.sin(tick * 0.24);
    for (let i = 0; i < 4; i++) {
      const at = this.knees[i] ?? 0;
      const side = i < 2 ? -1 : 1;
      const angle = wound * ((i % 2 === 0 ? 0.93 : 1.42) + wave);
      p.local[at] =
        (p.local[at] ?? 0) * (1 - weight) +
        weight * (Math.PI / 2 + side * (angle - 0.33));
      if (wound > 0.4) p.attachment[this.slots[i] ?? 0] = this.bent;
    }
  }
}

function expression(tick: number) {
  if (tick < TAKEOFF) return 0;
  if (tick < 31) return 1;
  if (tick < 67) return 2;
  if (tick < OPEN) return 3;
  return tick < LAND ? 4 : 5;
}

function compression(tick: number) {
  if (tick <= TAKEOFF) return Math.sin((Math.PI * tick) / TAKEOFF) * 0.65;
  const t = tick - LAND;
  if (t < 0) return 0;
  return Math.cos(t * 0.32) * (1 - ease.outQuad(t / 23));
}
