/**
 * Sockets: named places on bones where a game hangs hats, sparks or a
 * rider, read from a solved pose.
 */

import { suggestName } from './error.ts';
import { type Pose, POSE_STRIDE } from './pose.ts';
import type { Rig, SocketTable } from './rig.ts';

/** Numbers solveSocket writes: one matrix in Pose.world's order. */
const MATRIX = 6;

function socketOf(r: Rig, name: string): SocketTable {
  const socket = r.sockets.get(name);
  if (socket !== undefined) return socket;
  throw new RangeError(
    `Rig '${r.id}' has no socket '${name}': ${suggestName(name, [...r.sockets.keys()])}`,
  );
}

function refuseOut(length: number): never {
  throw new RangeError(
    `solveSocket got an out array of ${length} numbers: pass a Float64Array(6) for a b c d tx ty.`,
  );
}

/**
 * Writes socket `name`'s world matrix into out[0..5] (a b c d tx ty, as
 * WORLD_OFFSET orders Pose.world): its bone's solved matrix times the
 * socket's offset and rotation on that bone, so it follows the bone's
 * turn, scale and the root affine. Solve the pose with solveWorld first.
 * Throws a RangeError for a socket the rig does not have or an `out`
 * shorter than 6. @hot
 */
export function solveSocket(
  r: Rig,
  p: Pose,
  name: string,
  out: Float64Array,
): void {
  if (out.length < MATRIX) refuseOut(out.length);
  const s = socketOf(r, name);
  const o = s.bone * POSE_STRIDE;
  const w = p.world;
  const a = w[o] ?? 1;
  const b = w[o + 1] ?? 0;
  const c = w[o + 2] ?? 0;
  const d = w[o + 3] ?? 1;
  out[0] = a * s.a + c * s.b;
  out[1] = b * s.a + d * s.b;
  out[2] = a * s.c + c * s.d;
  out[3] = b * s.c + d * s.d;
  out[4] = a * s.tx + c * s.ty + (w[o + 4] ?? 0);
  out[5] = b * s.tx + d * s.ty + (w[o + 5] ?? 0);
}
