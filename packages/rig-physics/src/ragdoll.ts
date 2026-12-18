/**
 * Ragdoll: a rig's bones as jointed rigid bodies of a @kiln/physics world,
 * launched from two poses a physics step apart, driven toward a pose by
 * position motors, and read back into a pose to draw.
 */

import { dmath } from '@kiln/core';
import { BODY_STRIDE, type BodyId, type PhysicsWorld } from '@kiln/physics';
import { type Pose, POSE_STRIDE, type Rig } from '@kiln/rig';
import { axisAngle, outOfFrame, wrapAngle } from './frames.ts';
import { launch, type Limb, type RagdollSpec } from './launch.ts';

/** Numbers per limb in Ragdoll.state: x y cos sin vx vy w, from the latest read. */
const STATE = 7;
/** Bodies of other owners the read buffer starts with room for. */
const SPARE_BODIES = 64;

function refuse(problem: string): never {
  throw new RangeError(`[AGENT FIX]: Ragdoll: ${problem}.`);
}

function refusePose(r: Rig, what: string): never {
  refuse(
    `${what} is not a pose of rig '${r.id}' (${r.bones.length} bones); pass one its createPose made`,
  );
}

function refuseWeight(r: Rig, length: number): never {
  refuse(
    `drive got ${length} weights; give one per bone of rig '${r.id}' (${r.bones.length}), 0 for limp to 1 for the full motor`,
  );
}

/**
 * A rig's bones as jointed rigid bodies of one PhysicsWorld, for
 * presentation only. Each bone with a RigDef.physics entry becomes a
 * dynamic body (a box or capsule spanning the bone, or its hull), pinned
 * at its origin to the nearest bone above it that has one by a revolute
 * joint within that entry's limits; every other bone rides the body of the
 * nearest bone above it, or keeps its launch place when none has one. All
 * poses are solved with the root that places the rig in the world's px.
 */
export class Ragdoll<L extends string = string> {
  private readonly world: PhysicsWorld<L>;
  private readonly rig: Rig;
  private readonly motor: RagdollSpec<L>['motor'];
  private readonly limbs: Limb<L>[];
  private readonly carrier: Int16Array;
  private readonly offset: Float64Array;
  private readonly launched: Float64Array;
  /** Per limb, its body's id as read() writes it. */
  private readonly ids: Float64Array;
  private readonly state: Float64Array;
  /** Per limb, the motor target and weight drive last gave its joint (NaN: none yet). */
  private readonly aimed: Float64Array;
  private readonly weighed: Float64Array;
  private buffer: Float64Array;
  private freed = false;

  private constructor(
    w: PhysicsWorld<L>,
    r: Rig,
    s: RagdollSpec<L>,
    now: Pose,
    prev: Pose,
    dtS: number,
  ) {
    const made = launch(w, r, now, prev, dtS, s);
    this.world = w;
    this.rig = r;
    this.motor = s.motor;
    this.limbs = made.limbs;
    this.carrier = made.carrier;
    this.offset = made.offset;
    this.launched = made.launch;
    this.ids = Float64Array.from(made.limbs, (limb) => limb.id);
    this.state = new Float64Array(made.limbs.length * STATE);
    this.aimed = new Float64Array(made.limbs.length).fill(Number.NaN);
    this.weighed = new Float64Array(made.limbs.length).fill(Number.NaN);
    this.buffer = new Float64Array(
      (made.limbs.length + SPARE_BODIES) * BODY_STRIDE,
    );
  }

  /**
   * Spawns `r`'s ragdoll into `w` at `now`, moving as it moved from
   * `prev`: each body's velocity and spin are (now - prev) / dtS. Sample
   * both with aheadS 0 at consecutive physics steps (dtS apart, the world's
   * 1 / hz), never at frames, so the launch is the same at any display
   * rate. Throws a RangeError for poses of another rig, a dtS or thickness
   * that is not above 0, a rig without bodies, a box or capsule bone of
   * length 0, or a world too full for them (spawning none then).
   */
  static fromPose<L extends string>(
    w: PhysicsWorld<L>,
    r: Rig,
    now: Pose,
    prev: Pose,
    dtS: number,
    s: RagdollSpec<L>,
  ): Ragdoll<L> {
    return new Ragdoll(w, r, s, now, prev, dtS);
  }

  /**
   * Drives every joint toward the angle between its bones in `target` (a
   * solved pose), with the spec's motor scaled by the child bone's
   * `weight` (one per bone: 0 limp, 1 the full motor). A joint whose
   * target and weight are unchanged is left alone, so a still ragdoll can
   * sleep. Call it from sim ticks, before the world steps. @hot
   */
  drive(target: Pose, weight: Float64Array): void {
    this.alive();
    if (target.world.length !== this.launched.length)
      refusePose(this.rig, "drive's target");
    if (weight.length < this.rig.bones.length)
      refuseWeight(this.rig, weight.length);
    for (let k = 0; k < this.limbs.length; k += 1)
      this.driveLimb(target.world, weight, k);
  }

  /**
   * Writes where the bodies are now into p.world: each bone with a body at
   * its body, each other bone carried by the body of the nearest bone above
   * it, as rigidly as at launch (keeping scale, shear and mirror), and a
   * bone no body carries where it launched. Only p.world changes: draw it
   * as it is (RigView.apply, solveSocket), without solveWorld after. @hot
   */
  readInto(p: Pose): void {
    this.alive();
    if (p.world.length !== this.launched.length)
      refusePose(this.rig, "readInto's pose");
    this.readBodies();
    for (let i = 0; i < this.carrier.length; i += 1) this.placeBone(p.world, i);
  }

  /**
   * Frees bone `bone`'s body from its parent body, as a kick tears off a
   * limb, and returns it: the body is spawned again where it is, moving as
   * it moves, without the joint (the one before is despawned), and the
   * bodies hanging from it are jointed to the new one. A body that hangs
   * from none comes back as it is. Throws a RangeError for a bone without
   * a body.
   */
  detach(bone: string): BodyId {
    this.alive();
    const k = this.limbs.findIndex(
      (limb) => this.rig.bones[limb.bone] === bone,
    );
    const limb = this.limbs[k];
    if (limb === undefined)
      return refuse(
        `bone '${bone}' of rig '${this.rig.id}' has no body; detach one of ${this.limbs.map((l) => this.rig.bones[l.bone]).join(', ')}`,
      );
    if (limb.joint === null) return limb.id;
    this.readBodies();
    this.respawn(k, limb);
    for (const [c, child] of this.limbs.entries())
      if (child.parent === k && child.joint !== null)
        this.rejoin(c, child, limb);
    return limb.id;
  }

  /** Despawns every body (their joints go at the world's next step); once. Free it before its world. */
  free(): void {
    if (this.freed) return;
    this.freed = true;
    for (const limb of this.limbs) this.world.despawn(limb.id);
  }

  /** Motors limb `k`'s joint toward its bones' angle in `world`. @hot */
  private driveLimb(
    world: Float64Array,
    weight: Float64Array,
    k: number,
  ): void {
    const limb = this.limbs[k];
    const parent = this.limbs[limb?.parent ?? -1];
    if (limb === undefined || parent === undefined || limb.joint === null)
      return;
    const aim = wrapAngle(
      axisAngle(world, limb.bone * POSE_STRIDE) -
        axisAngle(world, parent.bone * POSE_STRIDE),
    );
    const share = weight[limb.bone] ?? 0;
    if (aim === this.aimed[k] && share === this.weighed[k]) return;
    this.aimed[k] = aim;
    this.weighed[k] = share;
    this.world.motor(
      limb.joint,
      aim,
      this.motor.k * share,
      this.motor.d * share,
      this.motor.maxForce,
    );
  }

  /** Reads the world and keeps each of this ragdoll's bodies in state. @hot */
  private readBodies(): void {
    let n = this.world.read(this.buffer);
    if (n * BODY_STRIDE >= this.buffer.length) n = this.readGrown();
    for (let j = 0; j < n; j += 1) {
      const at = j * BODY_STRIDE;
      const k = this.ids.indexOf(this.buffer[at] ?? 0);
      if (k >= 0) this.keep(k, at);
    }
  }

  /** Keeps the body read at buffer[at..] as limb `k`'s state. @hot */
  private keep(k: number, at: number): void {
    const out = this.buffer;
    const angle = out[at + 3] ?? 0;
    const s = k * STATE;
    this.state[s] = out[at + 1] ?? 0;
    this.state[s + 1] = out[at + 2] ?? 0;
    this.state[s + 2] = dmath.cos(angle);
    this.state[s + 3] = dmath.sin(angle);
    this.state[s + 4] = out[at + 4] ?? 0;
    this.state[s + 5] = out[at + 5] ?? 0;
    this.state[s + 6] = out[at + 6] ?? 0;
  }

  /** Despawns limb `k`'s body and spawns it again unjointed, where and as it moves now. */
  private respawn(k: number, limb: Limb<L>): void {
    const s = k * STATE;
    const at = this.state;
    this.world.despawn(limb.id);
    limb.id = this.world.spawn({
      ...limb.desc,
      x: at[s] ?? 0,
      y: at[s + 1] ?? 0,
      angle: dmath.atan2(at[s + 3] ?? 0, at[s + 2] ?? 1),
      vx: at[s + 4] ?? 0,
      vy: at[s + 5] ?? 0,
      spin: at[s + 6] ?? 0,
    });
    limb.joint = null;
    this.ids[k] = limb.id;
  }

  /** Joints limb `c` to `parent`'s new body at the pins it launched with; its motor is set again by the next drive. */
  private rejoin(c: number, child: Limb<L>, parent: Limb<L>): void {
    child.joint = this.world.joint({
      a: parent.id,
      b: child.id,
      kind: 'revolute',
      anchorA: child.anchorA,
      anchorB: child.anchorB,
      limits: child.limits,
    });
    this.aimed[c] = Number.NaN;
  }

  /** Reads into a buffer doubled until the world's bodies fit; returns how many there are. */
  private readGrown(): number {
    let n = this.buffer.length / BODY_STRIDE;
    while (n * BODY_STRIDE >= this.buffer.length) {
      this.buffer = new Float64Array(this.buffer.length * 2);
      n = this.world.read(this.buffer);
    }
    return n;
  }

  /** Writes bone `i`'s matrix from the body that carries it, or its launch matrix. @hot */
  private placeBone(world: Float64Array, i: number): void {
    const c = this.carrier[i] ?? -1;
    const o = i * POSE_STRIDE;
    if (c < 0) {
      for (let j = 0; j < POSE_STRIDE; j += 1)
        world[o + j] = this.launched[o + j] ?? 0;
      return;
    }
    const s = c * STATE;
    const at = this.state;
    outOfFrame(
      this.offset,
      o,
      at[s] ?? 0,
      at[s + 1] ?? 0,
      at[s + 2] ?? 1,
      at[s + 3] ?? 0,
      world,
      o,
    );
  }

  /** Throws once free() ran. */
  private alive(): void {
    if (this.freed)
      refuse('this ragdoll was freed; make another with Ragdoll.fromPose');
  }
}

export type { RagdollSpec } from './launch.ts';
