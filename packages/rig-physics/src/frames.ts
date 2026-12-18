/**
 * Rigid frames of ragdoll bodies: where a bone's body sits and how it is
 * turned, and bone matrices carried from one frame to another. Matrices are
 * Pose.world's six numbers (a b c d tx ty); a body frame is its centre and
 * the cosine and sine of its angle. Trigonometry is dmath's, so every engine
 * spawns the same bodies from the same poses.
 */

import { dmath } from '@kiln/core';

/** A full turn, radians. */
const TURN = 2 * Math.PI;

/**
 * A body's y axis runs along its bone: @kiln/physics lays a capsule along
 * its body's y axis, so every body turns a quarter turn back from its
 * bone's x axis, and joint angles between bodies equal those between bones.
 */
export const BODY_TURN = -Math.PI / 2;

/** `rad` brought into [-π, π]. */
export function wrapAngle(rad: number): number {
  return rad - TURN * Math.round(rad / TURN);
}

/** The angle of bone matrix `o`'s x axis in `world`, radians, y down. @hot */
export function axisAngle(world: Float64Array, o: number): number {
  return dmath.atan2(world[o + 1] ?? 0, world[o] ?? 1);
}

/** True when bone matrix `o` mirrors (a negative determinant, as under Fury's facing flip). */
export function mirrored(world: Float64Array, o: number): boolean {
  return (
    (world[o] ?? 1) * (world[o + 3] ?? 1) -
      (world[o + 1] ?? 0) * (world[o + 2] ?? 0) <
    0
  );
}

/** Where (x, y) in bone `o`'s axes lands in `world`: out[0], out[1]. */
export function boneToWorld(
  world: Float64Array,
  o: number,
  x: number,
  y: number,
  out: Float64Array,
): void {
  out[0] = (world[o] ?? 1) * x + (world[o + 2] ?? 0) * y + (world[o + 4] ?? 0);
  out[1] =
    (world[o + 1] ?? 0) * x + (world[o + 3] ?? 1) * y + (world[o + 5] ?? 0);
}

/**
 * Writes bone matrix `o` of `world` as seen from the body frame at
 * (x, y) turned by the angle of cosine `cos` and sine `sin` into
 * out[at..at+5]: the frame's inverse times the matrix.
 */
export function intoFrame(
  world: Float64Array,
  o: number,
  frame: readonly [x: number, y: number, cos: number, sin: number],
  out: Float64Array,
  at: number,
): void {
  const [x, y, cos, sin] = frame;
  const dx = (world[o + 4] ?? 0) - x;
  const dy = (world[o + 5] ?? 0) - y;
  out[at] = cos * (world[o] ?? 1) + sin * (world[o + 1] ?? 0);
  out[at + 1] = -sin * (world[o] ?? 1) + cos * (world[o + 1] ?? 0);
  out[at + 2] = cos * (world[o + 2] ?? 0) + sin * (world[o + 3] ?? 1);
  out[at + 3] = -sin * (world[o + 2] ?? 0) + cos * (world[o + 3] ?? 1);
  out[at + 4] = cos * dx + sin * dy;
  out[at + 5] = -sin * dx + cos * dy;
}

/**
 * Writes the matrix at local[at..at+5], held in a body frame, back into
 * world[o..o+5] with the body at (x, y) turned by the angle of cosine
 * `cos` and sine `sin`. @hot
 */
export function outOfFrame(
  local: Float64Array,
  at: number,
  x: number,
  y: number,
  cos: number,
  sin: number,
  world: Float64Array,
  o: number,
): void {
  const a = local[at] ?? 1;
  const b = local[at + 1] ?? 0;
  const c = local[at + 2] ?? 0;
  const d = local[at + 3] ?? 1;
  const tx = local[at + 4] ?? 0;
  const ty = local[at + 5] ?? 0;
  world[o] = cos * a - sin * b;
  world[o + 1] = sin * a + cos * b;
  world[o + 2] = cos * c - sin * d;
  world[o + 3] = sin * c + cos * d;
  world[o + 4] = x + cos * tx - sin * ty;
  world[o + 5] = y + sin * tx + cos * ty;
}

/** (x, y) seen from the body frame at (fx, fy) turned by the angle of cosine `cos` and sine `sin`. */
export function pointInFrame(
  x: number,
  y: number,
  frame: readonly [x: number, y: number, cos: number, sin: number],
): [number, number] {
  const [fx, fy, cos, sin] = frame;
  return [cos * (x - fx) + sin * (y - fy), -sin * (x - fx) + cos * (y - fy)];
}
