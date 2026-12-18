/**
 * What the ragdoll tests share: a world on the physics package's test
 * scale (40 px to the metre at 60 Hz), the doll's spec, poses of the doll
 * along its gallop, and reads of bones and bodies.
 */

import assert from 'node:assert/strict';
import {
  BODY_STRIDE,
  type PhysicsWorld,
  type WorldOptions,
} from '../../../physics/src/index.ts';
import {
  type Affine,
  createPose,
  IDENTITY_AFFINE,
  playClip,
  type Pose,
  POSE_STRIDE,
  type Rig,
  sample,
  solveWorld,
  type Track,
} from '../../../rig/src/index.ts';
import type { Ragdoll, RagdollSpec } from '../../src/index.ts';

/** The doll's layer touches only the ground, so its limbs pass through each other. */
export type DollLayer = 'doll' | 'ground';

/** 60 Hz, no gravity, 40 px per metre. */
export const WORLD: WorldOptions<DollLayer> = {
  hz: 60,
  gravity: [0, 0],
  unitsPerMetre: 40,
  layers: { doll: [], ground: ['doll'] },
  maxBodies: 64,
};

/** One physics step at WORLD.hz, s. */
export const STEP_S = 1 / WORLD.hz;

/** The doll's bodies: 10 px thick, with a limb's motor. */
export const SPEC: RagdollSpec<DollLayer> = {
  layer: 'doll',
  thickness: 10,
  motor: { k: 1000, d: 200, maxForce: 1e6 },
};

/** Fury's facing flip, placed at (200, 100). */
export const FACING_LEFT: Affine = {
  a: -1,
  b: 0,
  c: 0,
  d: 1,
  tx: 200,
  ty: 100,
};

/** A pose of `r` along `clip` at `time` s, solved with `root`. */
export function poseAt(
  r: Rig,
  clip: string,
  time: number,
  root: Affine = IDENTITY_AFFINE,
): Pose {
  const tracks: Track[] = [];
  playClip(tracks, 0, clip).time = time;
  const pose = createPose(r);
  sample(r, tracks, 0, pose);
  solveWorld(r, pose, root);
  return pose;
}

/** Bone `name`'s six world numbers in `p`. */
export function matrixOf(r: Rig, p: Pose, name: string): number[] {
  const o = (r.boneIndex.get(name) ?? -1) * POSE_STRIDE;
  return Array.from(p.world.subarray(o, o + POSE_STRIDE));
}

/** Where (x, y) in the axes of bone matrix `m` lands. */
export function onBone(
  m: readonly number[],
  x: number,
  y: number,
): [number, number] {
  const [a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0] = m;
  return [a * x + c * y + tx, b * x + d * y + ty];
}

/** Bone `name`'s origin in `p`, px. */
export function originOf(r: Rig, p: Pose, name: string): [number, number] {
  const [, , , , tx = 0, ty = 0] = matrixOf(r, p, name);
  return [tx, ty];
}

/** A fresh pose of `r` that `ragdoll` has read its bodies into. */
export function readBack(r: Rig, ragdoll: Ragdoll<DollLayer>): Pose {
  const back = createPose(r);
  ragdoll.readInto(back);
  return back;
}

/** Bone `name`'s x axis angle in `p`, radians. */
export function angleOf(r: Rig, p: Pose, name: string): number {
  const [a = 1, b = 0] = matrixOf(r, p, name);
  return Math.atan2(b, a);
}

/** The angle from bone `parent` to bone `child` in `p`, in [-π, π]. */
export function between(
  r: Rig,
  p: Pose,
  parent: string,
  child: string,
): number {
  const turn = angleOf(r, p, child) - angleOf(r, p, parent);
  return turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI));
}

/** Every body read() writes, as [id, x, y, angle, vx, vy, w] rows. */
export function rows(world: PhysicsWorld<DollLayer>): number[][] {
  const out = new Float64Array(WORLD.maxBodies * BODY_STRIDE);
  const n = world.read(out);
  return Array.from({ length: n }, (_, i) =>
    Array.from(out.subarray(i * BODY_STRIDE, (i + 1) * BODY_STRIDE)),
  );
}

/** Steps `world` n times. */
export function steps(world: PhysicsWorld<DollLayer>, n: number): void {
  for (let i = 0; i < n; i += 1) world.step();
}

/** Each of `actual` within `tolerance` of `expected`. */
export function near(
  actual: readonly number[],
  expected: readonly number[],
  tolerance: number,
  what = '',
): void {
  assert.equal(actual.length, expected.length, what);
  actual.forEach((v, i) => {
    const e = expected[i] ?? Number.NaN;
    assert.ok(
      Math.abs(v - e) <= tolerance,
      `${what}[${i}]: ${v}, expected ${e} within ${tolerance}`,
    );
  });
}
