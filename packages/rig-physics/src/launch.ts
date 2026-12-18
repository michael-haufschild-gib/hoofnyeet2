/**
 * Launching a ragdoll: a body per bone with a RigDef.physics entry, in bone
 * order, each jointed to the nearest bone above it that has one, and each
 * bone's place on the body that carries it.
 */

import { dmath } from '@kiln/core';
import type { BodyDesc, BodyId, JointId, PhysicsWorld } from '@kiln/physics';
import { type PhysicsDef, type Pose, POSE_STRIDE, type Rig } from '@kiln/rig';
import { intoFrame, mirrored, pointInFrame } from './frames.ts';
import { limbDesc, type Placement } from './limbs.ts';

/** How a Ragdoll lays out and drives its bodies. */
export interface RagdollSpec<L extends string> {
  /** The world layer every body goes on. */
  readonly layer: L;
  /** Px across a box or capsule body in its bone's axes (a capsule's diameter). */
  readonly thickness: number;
  /**
   * The joints' position motor at weight 1, as PhysicsWorld.motor takes
   * it: stiffness k (1/s²), damping d (1/s) and the force cap. A limb
   * pinned at one end needs about k = 1000, d = 200.
   */
  readonly motor: {
    readonly k: number;
    readonly d: number;
    readonly maxForce: number;
  };
}

/** One body of a ragdoll and the joint that hangs it from its parent body. */
export interface Limb<L extends string> {
  readonly bone: number;
  /** The limb this one hangs from, -1 for none. */
  readonly parent: number;
  /** What it was spawned from; detach spawns it again from this. */
  readonly desc: BodyDesc<L>;
  /** The joint's pin in the parent body's frame, px. */
  readonly anchorA: readonly [number, number];
  /** The joint's pin in this body's frame, px. */
  readonly anchorB: readonly [number, number];
  /** b's angle minus a's, as the world measures it, radians. */
  readonly limits: readonly [number, number] | undefined;
  id: BodyId;
  joint: JointId | null;
}

/** A launched ragdoll's bodies and how each bone rides them. */
export interface Launched<L extends string> {
  readonly limbs: Limb<L>[];
  /** Per bone, the limb it rides: its own, else the nearest bone above with one; -1 for none. */
  readonly carrier: Int16Array;
  /** Per bone, its launch matrix in its carrier's frame (POSE_STRIDE numbers). */
  readonly offset: Float64Array;
  /** Every bone's launch matrix, for bones no body carries. */
  readonly launch: Float64Array;
}

/** A limb before it is spawned: its bone, parent limb, body and launch placement. */
interface Plan<L extends string> {
  readonly bone: number;
  readonly parent: number;
  readonly desc: BodyDesc<L>;
  readonly at: Placement;
  readonly limits: readonly [number, number] | undefined;
}

function refuse(problem: string): never {
  throw new RangeError(`[AGENT FIX]: Ragdoll.fromPose: ${problem}.`);
}

/** Throws unless the poses belong to `r`, dtS is a step, and the spec and rig can make bodies. */
function checkLaunch(
  r: Rig,
  poses: readonly Pose[],
  dtS: number,
  thickness: number,
): void {
  const n = r.bones.length * POSE_STRIDE;
  if (poses.some((p) => p.world.length !== n))
    refuse(
      `it got a pose of another rig; pass two poses of rig '${r.id}' made by its createPose`,
    );
  if (!(Number.isFinite(dtS) && dtS > 0))
    refuse(
      `dtS is the physics step from prev to now, a finite number of seconds above 0, not ${dtS}`,
    );
  if (!(Number.isFinite(thickness) && thickness > 0))
    refuse(
      `spec.thickness is px across a box or capsule, a finite number above 0, not ${thickness}`,
    );
  if (Object.keys(r.def.physics ?? {}).length === 0)
    refuse(
      `rig '${r.id}' has no RigDef.physics bodies; give the bones that fly a box, capsule or hull`,
    );
}

/** Bone `bone`'s physics entry, or undefined. */
function physicsOf(r: Rig, bone: number): PhysicsDef | undefined {
  const bodies = r.def.physics ?? {};
  const name = r.bones[bone] ?? '';
  return Object.hasOwn(bodies, name) ? bodies[name] : undefined;
}

/** A placement as the frame intoFrame and pointInFrame take. */
function frameOf(at: Placement): [number, number, number, number] {
  return [at.x, at.y, dmath.cos(at.angle), dmath.sin(at.angle)];
}

/**
 * Joint limits as the world measures them: a mirrored bone turns the
 * other way on screen, so [min, max] becomes [-max, -min].
 */
function worldLimits(
  limits: readonly [number, number] | undefined,
  flip: boolean,
): readonly [number, number] | undefined {
  if (limits === undefined || !flip) return limits;
  return [-limits[1], -limits[0]];
}

/** Every limb of `r` laid out from the poses, and the limb each bone rides. */
function planLimbs<L extends string>(
  r: Rig,
  poses: {
    readonly now: Float64Array;
    readonly prev: Float64Array;
    readonly dtS: number;
  },
  s: RagdollSpec<L>,
): { plans: Plan<L>[]; carrier: Int16Array } {
  const carrier = new Int16Array(r.bones.length).fill(-1);
  const plans: Plan<L>[] = [];
  for (let i = 0; i < r.bones.length; i += 1) {
    const parent = r.parent[i] ?? -1;
    const above = parent >= 0 ? (carrier[parent] ?? -1) : -1;
    const def = physicsOf(r, i);
    if (def === undefined) {
      carrier[i] = above;
      continue;
    }
    const flip = mirrored(poses.now, i * POSE_STRIDE);
    carrier[i] = plans.length;
    plans.push({
      bone: i,
      parent: above,
      ...limbDesc(r, i, def, poses, s),
      limits: worldLimits(def.limits, flip),
    });
  }
  return { plans, carrier };
}

/** Each bone's launch matrix in the frame of the limb it rides. */
function offsets<L extends string>(
  world: Float64Array,
  carrier: Int16Array,
  plans: readonly Plan<L>[],
): Float64Array {
  const offset = new Float64Array(world.length);
  carrier.forEach((c, i) => {
    const plan = plans[c];
    if (plan !== undefined)
      intoFrame(
        world,
        i * POSE_STRIDE,
        frameOf(plan.at),
        offset,
        i * POSE_STRIDE,
      );
  });
  return offset;
}

/** The limb of `plan` as body `id`, with its joint's pins at its bone's origin; not jointed yet. */
function limbOf<L extends string>(
  plan: Plan<L>,
  plans: readonly Plan<L>[],
  world: Float64Array,
  id: BodyId,
): Limb<L> {
  const o = plan.bone * POSE_STRIDE;
  const [x, y] = [world[o + 4] ?? 0, world[o + 5] ?? 0];
  const above = plans[plan.parent];
  return {
    bone: plan.bone,
    parent: plan.parent,
    desc: plan.desc,
    anchorA:
      above === undefined
        ? ([0, 0] as const)
        : pointInFrame(x, y, frameOf(above.at)),
    anchorB: pointInFrame(x, y, frameOf(plan.at)),
    limits: plan.limits,
    id,
    joint: null,
  };
}

/** Joints `limb` to the limb it hangs from, if any. */
function joinLimb<L extends string>(
  w: PhysicsWorld<L>,
  limb: Limb<L>,
  limbs: readonly Limb<L>[],
): void {
  const parent = limbs[limb.parent];
  if (parent === undefined) return;
  limb.joint = w.joint({
    a: parent.id,
    b: limb.id,
    kind: 'revolute',
    anchorA: limb.anchorA,
    anchorB: limb.anchorB,
    limits: limb.limits,
  });
}

/** Spawns every plan in order, then joints them; a failure despawns what it spawned, then throws. */
function spawnAll<L extends string>(
  w: PhysicsWorld<L>,
  plans: readonly Plan<L>[],
  world: Float64Array,
): Limb<L>[] {
  const limbs: Limb<L>[] = [];
  try {
    for (const plan of plans)
      limbs.push(limbOf(plan, plans, world, w.spawn(plan.desc)));
    for (const limb of limbs) joinLimb(w, limb, limbs);
  } catch (error) {
    for (const limb of limbs) w.despawn(limb.id);
    throw error;
  }
  return limbs;
}

/**
 * Spawns the ragdoll of `r` from `now` (and the velocity from `prev`,
 * dtS seconds of physics earlier) into `w`. Throws a RangeError for
 * poses of another rig, a bad dtS or thickness, a rig without bodies, a
 * box or capsule bone of length 0, or a world too full (spawning nothing).
 */
export function launch<L extends string>(
  w: PhysicsWorld<L>,
  r: Rig,
  now: Pose,
  prev: Pose,
  dtS: number,
  s: RagdollSpec<L>,
): Launched<L> {
  checkLaunch(r, [now, prev], dtS, s.thickness);
  const { plans, carrier } = planLimbs(
    r,
    { now: now.world, prev: prev.world, dtS },
    s,
  );
  const offset = offsets(now.world, carrier, plans);
  const limbs = spawnAll(w, plans, now.world);
  return { limbs, carrier, offset, launch: Float64Array.from(now.world) };
}
