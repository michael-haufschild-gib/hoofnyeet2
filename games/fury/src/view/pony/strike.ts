import { type Container, MeshSimple, Sprite, Texture } from 'pixi.js';
import { ease, type Scope } from '../../../../../packages/core/src/index';
import {
  attachmentAt,
  type Pose,
  POSE_STRIDE,
  type Rig,
  slotAt,
} from '../../../../../packages/rig/src/index';
import { PONY_BENT_LENGTH } from '../../rigs/pony';
import type { FuryState, Side } from '../../sim/types/types';
import { LEG_SIZE } from './pivots';

/** Only the finishing contact stretches. The legs and the target share this clock. @hot */
export function winningDelay(s: FuryState) {
  if (s.phase !== 'clear') return 0;
  const age = s.time - s.since;
  const loaded = Math.min(CONTACT_TIME, age * 0.5);
  return loaded * (1 - ease.smoothstep((age - 0.16) / 0.29));
}

/** Buttercup's resting depth between the front and back rows of attackers. */
export const PONY_LANE = 7;
/** Six ticks of loaded contact, then roughly nine to hand the leg back to its clip. */
export const CONTACT_TIME = 0.05;
/** Even the closest passing lane and its loose helmet stay behind the impact. */
export const CONTACT_LANE = 14;
const RECOIL = 0.075;
/** The centre of the shoe is just off the axis, in the direction of the toe. */
const SOLE_OFFSET = 2.5;

/**
 * Rows across the painted upper leg, from the cap over the hip to the seam
 * on the shin. The fur fringe and the actual shoe stay on the rigid end.
 * The last column thickens the elbow over the top of the rigid piece.
 */
const ROWS = [
  [0, 0],
  [0.1, 0.02],
  [0.16, 0.09],
  [0.2, 0.08],
  [0.24, 0.1],
  [0.28, 0.16],
  [0.32, 0.24],
  [0.36, 0.31],
  [0.4, 0.37],
  [0.425, 0.37],
  [0.45, 0.36],
  [0.475, 0.29],
  [0.5, 0.17],
  [0.525, 0.08],
  [0.55, 0],
] as const;

/** Speed lines on the longest punches. Sample the same sliver of fur as the shin. */
const STREAKS = [
  [8, 13, 62],
  [-7, 17, 30],
  [19, -14, 41],
] as const;

function upperLeg(scope: Scope) {
  const mesh = new MeshSimple({
    texture: Texture.EMPTY,
    label: 'pony:shin',
    visible: false,
    vertices: new Float32Array(ROWS.length * 4 + STREAKS.length * 6),
    uvs: new Float32Array([
      ...ROWS.flatMap(([v]) => [0, v, 1, v]),
      ...STREAKS.flatMap(() => [0.43, 0.25, 0.54, 0.25, 0.5, 0.39]),
    ]),
    indices: new Uint32Array([
      ...ROWS.slice(1).flatMap((_, i) => {
        const n = i * 2;
        return [n, n + 1, n + 2, n + 1, n + 3, n + 2];
      }),
      ...STREAKS.flatMap((_, i) => {
        const n = ROWS.length * 2 + i * 3;
        return [n, n + 1, n + 2];
      }),
    ]),
  });
  mesh.autoUpdate = false;
  scope.onDispose(() => {
    const { geometry } = mesh;
    mesh.destroy();
    geometry.destroy(true);
  });
  return mesh;
}

/**
 * A loaded leg bends behind the hoof. Pull the middle taut, push a bulge
 * back towards the shoulder and let the knee spring up as the foot recoils.
 * The mesh lives on the same bone as the visible shoe, in its local units.
 * @hot
 */
function flex(
  mesh: MeshSimple,
  gap: number,
  side: Side,
  age: number,
  drive: number,
  curl = 0,
) {
  const { width, height, anchorY } = LEG_SIZE;
  const points = mesh.vertices;
  const bend = Math.min(24, gap);
  const push = ease.outQuad(gap / 24);
  const pressure = drive * ease.outQuad(gap / 12);
  const long = ease.linear((gap - 24) / 84);
  const spring = 4 * (1 - drive) * drive;
  const bow = curl - side * long * (3 + spring * 11);
  const wave = 1 - ease.outQuad(age / 0.064);
  let i = 0;
  for (const [v, swell] of ROWS) {
    const t = ease.linear((v - 0.16) / 0.24);
    const end = ease.linear((0.55 - v) / 0.15);
    const waist = 16 * t * t * (1 - t) * (1 - t);
    const hip = 1 - ease.smoothstep((v - 0.13) / 0.15);
    const shock = Math.max(0, 1 - Math.abs(t - wave) * 3) * end;
    const puff = pressure * (hip * 0.32 + shock * 0.21);
    const grow = push * swell + puff - 0.36 * long * waist;
    const radius = (1 + grow) * width * 0.5;
    const x = (v - anchorY) * height - bend * end - (gap - bend) * (1 - t);
    points[i++] = x;
    points[i++] = bow * waist + radius;
    points[i++] = x;
    points[i++] = bow * waist - radius;
  }
  const speed =
    ease.smoothstep((gap - 52) / 88) *
    (1 - ease.smoothstep(age / CONTACT_TIME));
  for (const [x, y, length] of STREAKS) {
    points[i++] = x;
    points[i++] = y * side;
    points[i++] = x - speed * 6;
    points[i++] = (y + 2.1 * speed) * side;
    points[i++] = x - speed * length;
    points[i++] = y * side;
  }
  mesh.geometry.getBuffer('aPosition').update();
}

/** The target stays in its lane even when Buttercup turns her rump to the other side. */
export class HoofMark {
  x = 0;
  y = 0;
  private at = -1;
  plantedAt = -1;
  locked = false;

  /** The hoof stays pinned through the last tick of compression, then recoils. */
  heldAt(time: number) {
    const age = time - this.plantedAt;
    return this.locked && age >= 0 && age <= CONTACT_TIME + 1e-7;
  }

  /** Resample the same impact as the victim deforms, without resetting the clock. */
  strike(x: number, y: number, at: number, plantedAt: number) {
    if (at < this.at) return;
    this.x = x;
    this.y = y;
    this.at = at;
    this.plantedAt = plantedAt;
    this.locked = true;
  }

  /** Order presses by their real tick, but compare both legs on the same slowed contact clock. */
  interrupt(at: number, plantedAt: number) {
    if (at <= this.at) return;
    this.locked = false;
    this.at = at;
    this.plantedAt = plantedAt;
  }
}

/** The near hind leg delivers a buck. The far hind leg can scissor across in a split. */
export class StrikingHoof {
  readonly hip = { x: 0, y: 0 };
  private readonly side: Side;
  private readonly base: number;
  private readonly slot: number;
  private readonly trail: number;
  private readonly trailingSlot: number;
  private readonly head: number;
  private readonly skull: number;
  private readonly length: number;
  private readonly straight: number;
  private readonly bent: number;
  private readonly limb: Container;
  readonly view: MeshSimple;
  private x = 0;
  private y = 0;
  private raised = false;
  private lean = 0;
  private last = 0;

  // In a demolition both hind shoes drive rearward into the same panel.
  constructor(
    side: Side,
    rig: Rig,
    p: Pose,
    drawn: Container,
    scope: Scope,
    leg: Side = side,
  ) {
    const name = leg === 1 ? 'backLeg1' : 'backLeg2';
    const slot = slotAt(rig, name);
    const bone = rig.slotBone[slot] ?? 0;
    const limb = drawn.getChildByLabel(name);
    if (!limb) throw new RangeError('Pony rig has no striking slot ' + name);
    this.side = side;
    this.base = bone * POSE_STRIDE;
    this.slot = slot;
    this.trailingSlot = slotAt(rig, side === 1 ? 'frontLeg1' : 'backLeg1');
    this.trail = (rig.slotBone[this.trailingSlot] ?? 0) * POSE_STRIDE;
    this.head = slotAt(rig, 'head');
    this.skull = (rig.slotBone[this.head] ?? 0) * POSE_STRIDE;
    this.length = rig.length[bone] ?? 0;
    this.straight = attachmentAt(rig, 'straightLeg');
    this.bent = attachmentAt(rig, 'bentLeg');
    this.limb = limb;
    this.view = upperLeg(scope);
    this.readHip(p);
  }

  /** Wear the rig's existing coat, tint and shadow, including after a change of skin. */
  dress() {
    const leg = this.limb.getChildByLabel('straightLeg');
    if (!(leg instanceof Sprite)) throw new RangeError('Missing straight leg');
    this.view.texture = leg.texture;
    this.limb.addChild(this.view);
  }

  private readHip(p: Pose) {
    this.hip.x = p.world[this.base + 4] ?? 0;
    this.hip.y = p.world[this.base + 5] ?? 0;
  }

  /** The far side braces under the belly instead of punching through a nearby target. */
  private brace(p: Pose, drive: number) {
    const w = p.world;
    const i = this.trail;
    const length =
      p.attachment[this.trailingSlot] === this.bent
        ? PONY_BENT_LENGTH
        : this.length;
    const root = w[i + 4] ?? 0;
    const toe = root + length * (w[i] ?? 0) - SOLE_OFFSET * (w[i + 2] ?? 0);
    const past = this.side * (toe - this.x) + 7;
    w[i + 4] = root - this.side * Math.max(0, Math.min(52, past)) * drive;
  }

  /** The far heel may pass over the nose in a high split. */
  private guard(p: Pose, drive: number, time: number) {
    if (drive === 0 && this.lean === 0) {
      this.last = time;
      return;
    }
    const head = this.skull;
    const w = p.world;
    const x = w[head + 4] ?? 0;
    const y = w[head + 5] ?? 0;
    const high = ease.smoothstep((-this.y - 58) / 41);
    const close = ease.smoothstep((138 - this.x) / 66);
    const facing = ease.smoothstep(((w[head] ?? 0) - 0.43) / 0.45);
    const pull = high * close * facing * drive;
    const elapsed = Math.max(0, time - this.last);
    this.lean = Math.max(pull, this.lean - 21 * elapsed);
    this.last = time;
    w[head + 4] = x - this.lean * 28;
    w[head + 5] = y - this.lean * 8;
  }

  /** A somersault can swing the nose across even the near shoe. Either leg may already be up. */
  private showContact(p: Pose, drive: number) {
    if (drive <= 0.42) {
      this.raised = false;
      return;
    }
    const dx = this.x - (p.world[this.skull + 4] ?? 0);
    const dy = this.y - (p.world[this.skull + 5] ?? 0);
    const reach = this.raised ? 72 : 66;
    this.raised = dx * dx + dy * dy < reach * reach;
    if (!this.raised) return;
    const at = p.order.indexOf(this.slot);
    p.order.copyWithin(at, at + 1);
    p.order[this.head] = this.slot;
    p.orderChanged = true;
  }

  /** Locks the shoe to its victim for the impact, then releases it on a high arc. */
  apply(
    p: Pose,
    time: number,
    mark: HoofMark,
    face: Side,
    split: boolean,
    bend = 0,
  ) {
    this.readHip(p);
    const age = time - mark.plantedAt;
    this.x = mark.x * face;
    this.y = mark.y;
    const drive = 1 - ease.smoothstep((age - CONTACT_TIME) / RECOIL);
    const live =
      mark.locked && age >= 0 && drive > 0 && (this.side === -1 || split);
    this.showContact(p, live ? drive : 0);
    if (this.side === 1) this.guard(p, live ? drive : 0, time);
    if (!live) {
      this.view.visible = false;
      return false;
    }
    if (!split || this.side === 1) this.brace(p, drive);
    const gap = this.aim(p, drive, age);
    this.view.visible = gap > 0.01;
    if (this.view.visible)
      flex(
        this.view,
        gap,
        this.side,
        age,
        drive,
        bend * ease.smoothstep(gap / 60),
      );
    return true;
  }

  /** A kink runs to the ankle and back, keeping the heel rigid and on its original hip. @hot */
  whip(p: Pose, gap: number, bend: number) {
    const w = p.world;
    const o = this.base;
    const dy = w[o + 1] ?? 0;
    if (dy > 0) gap = Math.min(gap, -this.hip.y / dy - this.length);
    if (gap <= 0.1) return;
    this.view.visible = true;
    w[o + 4] = this.hip.x + gap * (w[o] ?? 0);
    w[o + 5] = this.hip.y + gap * dy;
    flex(this.view, gap, this.side, CONTACT_TIME, 0, bend);
  }

  /** The boot keeps its width and a blunt end even when the hit is several leg lengths away. */
  private aim(p: Pose, drive: number, age: number) {
    const w = p.world;
    const o = this.base;
    const a = w[o] ?? 0;
    const b = w[o + 1] ?? 0;
    const c = w[o + 2] ?? 0;
    const d = w[o + 3] ?? 0;
    const big = Math.sqrt(a * a + b * b);
    const normal =
      p.attachment[this.slot] === this.bent ? PONY_BENT_LENGTH : this.length;
    const toeX = this.hip.x + normal * a - SOLE_OFFSET * c;
    const toeY = this.hip.y + normal * b - SOLE_OFFSET * d;
    const spring = 4 * drive * (1 - drive);
    const lift = Math.min(19, Math.abs(this.x - toeX) * 0.17);
    // A straight return from overhead can pass right through the pivot.
    // Sweep the ankle outward first so it turns continuously on the way down.
    const overhead = ease.smoothstep((this.hip.y - this.y - 16) / 78);
    const near = ease.smoothstep((150 - Math.abs(this.x - this.hip.x)) / 125);
    const arc = normal * big * overhead * near * Math.sqrt(spring);
    const tx = toeX + drive * (this.x - toeX) + this.side * arc;
    const ty = toeY + drive * (this.y - toeY) - spring * lift;
    const press = 1 - ease.smoothstep(age / CONTACT_TIME);
    const width = big * (1 + drive * (0.08 + press * 0.16));
    const sole = SOLE_OFFSET * width;

    // A very late hit tucks the hip into the torso instead of folding the shoe backwards.
    const lateral = this.side * (tx - this.hip.x);
    const dy = ty - this.hip.y;
    const tuck =
      drive *
      ease.smoothstep(
        (normal * big * 0.8 - Math.abs(dy)) / (normal * big * 0.36),
      );
    const dx = this.side * (lateral + tuck * Math.max(0, 19 - lateral));
    const square = dx * dx + dy * dy;
    const reach = Math.sqrt(Math.max(0, square - sole * sole));
    const x =
      square > sole * sole ? (dx * reach - dy * sole) / square : this.side;
    const y = square > sole * sole ? (dy * reach + dx * sole) / square : 0;
    const limit = big * (1.15 - 0.12 * press);
    const long = reach > normal * limit;
    const length = long ? this.length : normal;
    if (long) p.attachment[this.slot] = this.straight;
    const along = Math.min(limit, Math.max(big * 0.76, reach / length));
    const shift = length * along;
    w[o] = x * along;
    w[o + 1] = y * along;
    w[o + 2] = -y * width;
    w[o + 3] = x * width;
    w[o + 4] = tx - x * shift - y * sole;
    w[o + 5] = ty - y * shift + x * sole;
    return Math.max(0, reach - shift) / along;
  }
}
