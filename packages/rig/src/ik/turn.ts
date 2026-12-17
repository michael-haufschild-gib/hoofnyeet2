/**
 * What every IK solve shares: reading pose arrays, turning a bone the short
 * way round toward a rotation by a mix, and aiming a reach at a target,
 * with exact shortcuts for zero angles so poses at rest call no dmath.
 */

import { dmath } from '@kiln/core';

/** A full turn, radians. */
const TURN = 2 * Math.PI;
/** Lengths (px) and scale determinants below this count as collapsed. */
export const COLLAPSED = 1e-9;

/** Entry `i` of a pose array, which is always in range. @hot */
export function read(values: Float64Array, i: number): number {
  return values[i] ?? 0;
}

/** cos(angle), exactly 1 for 0 without a call. @hot */
export function cosOf(angle: number): number {
  return angle === 0 ? 1 : dmath.cos(angle);
}

/** sin(angle), exactly ±0 for ±0 without a call. @hot */
export function sinOf(angle: number): number {
  return angle === 0 ? angle : dmath.sin(angle);
}

/** The angle of (x, y), exactly 0 along +x without a call. @hot */
export function angleOf(x: number, y: number): number {
  return y === 0 && x > 0 ? 0 : dmath.atan2(y, x);
}

/** True when (x, y) is too short to have a direction. @hot */
export function collapsed(x: number, y: number): boolean {
  return Math.abs(x) + Math.abs(y) < COLLAPSED;
}

/** Turns bone `o` from its rotation toward `to` the short way round, by `mix`. @hot */
export function turnToward(
  local: Float64Array,
  o: number,
  to: number,
  mix: number,
): void {
  const from = read(local, o + 2);
  const delta = to - from;
  local[o + 2] = from + (delta - TURN * Math.round(delta / TURN)) * mix;
}

/**
 * Turns bone `o` so reach (vx, vy), in its axes before its rotation, points
 * along (dx, dy) in its parent's axes, by `mix`: the rotation is the angle
 * from the reach to the target; leaves it when either has no length. @hot
 */
export function aim(
  local: Float64Array,
  o: number,
  vx: number,
  vy: number,
  dx: number,
  dy: number,
  mix: number,
): void {
  if (collapsed(vx, vy) || collapsed(dx, dy)) return;
  turnToward(local, o, angleOf(vx * dx + vy * dy, vx * dy - vy * dx), mix);
}
