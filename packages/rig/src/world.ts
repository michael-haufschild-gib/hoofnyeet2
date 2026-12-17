/**
 * solveWorld: each bone's world matrix from its local transform and its
 * parent's, by the bone's inherit mode, then the whole rig placed by a root
 * affine. Trigonometry is dmath's, so every engine gets the same bits.
 */

import { dmath } from '@kiln/core';
import { type Pose, POSE_STRIDE } from './pose.ts';
import { INHERIT_CODE, type Rig } from './rig.ts';

/**
 * A 2D affine transform in Pixi and canvas order: (x, y) maps to
 * (a x + c y + tx, b x + d y + ty), px.
 */
export interface Affine {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly tx: number;
  readonly ty: number;
}

/** The affine that leaves every point where it is. */
export const IDENTITY_AFFINE: Affine = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };

/** Squared parent x-axis length below which noRotation reads the y axis instead. */
const DEGENERATE_AXIS = 0.0001;
/** Length below which noScale leaves the direction unnormalised. */
const DEGENERATE_DIRECTION = 0.00001;

/**
 * Writes bone `o`'s local 2x2 matrix into world[o..o+3], its rotation
 * turned by `turn` radians. @hot
 */
function localMatrix(
  local: Float64Array,
  world: Float64Array,
  o: number,
  turn: number,
): void {
  const rotation = (local[o + 2] ?? 0) + turn;
  const scaleX = local[o + 3] ?? 1;
  const scaleY = local[o + 4] ?? 1;
  const shear = local[o + 5] ?? 0;
  const cos = rotation === 0 ? 1 : dmath.cos(rotation);
  const sin = rotation === 0 ? rotation : dmath.sin(rotation);
  const cosX = shear === 0 ? cos : dmath.cos(rotation + shear);
  const sinX = shear === 0 ? sin : dmath.sin(rotation + shear);
  world[o] = cosX * scaleX;
  world[o + 1] = sinX * scaleX;
  world[o + 2] = -sin * scaleY;
  world[o + 3] = cos * scaleY;
}

/** Replaces world[o..o+3] with (a b c d) times it. @hot */
function premultiply(
  world: Float64Array,
  o: number,
  a: number,
  b: number,
  c: number,
  d: number,
): void {
  const la = world[o] ?? 1;
  const lb = world[o + 1] ?? 0;
  const lc = world[o + 2] ?? 0;
  const ld = world[o + 3] ?? 1;
  world[o] = a * la + c * lb;
  world[o + 1] = b * la + d * lb;
  world[o + 2] = a * lc + c * ld;
  world[o + 3] = b * lc + d * ld;
}

/** Places bone `o`'s origin: its local x, y through the parent's full matrix. @hot */
function translate(
  local: Float64Array,
  world: Float64Array,
  o: number,
  p: number,
): void {
  const x = local[o] ?? 0;
  const y = local[o + 1] ?? 0;
  world[o + 4] =
    (world[p] ?? 1) * x + (world[p + 2] ?? 0) * y + (world[p + 4] ?? 0);
  world[o + 5] =
    (world[p + 1] ?? 0) * x + (world[p + 3] ?? 1) * y + (world[p + 5] ?? 0);
}

/**
 * The parent's frame (pa pb pc pd) with its rotation and reflection taken
 * out, keeping its scale along its own axes: the parent's x axis (or y axis,
 * when x has collapsed) sets the angle the child's rotation is measured
 * from. @hot
 */
function solveNoRotation(
  local: Float64Array,
  world: Float64Array,
  o: number,
  pa: number,
  pb: number,
  pc: number,
  pd: number,
): void {
  const axis = pa * pa + pb * pb;
  if (axis > DEGENERATE_AXIS) {
    const s = Math.abs(pa * pd - pc * pb) / axis;
    localMatrix(local, world, o, -dmath.atan2(pb, pa));
    premultiply(world, o, pa, pb, -pb * s, pa * s);
  } else {
    localMatrix(local, world, o, -dmath.atan2(-pc, pd));
    premultiply(world, o, 0, 0, pc, pd);
  }
}

/**
 * The child's x axis points where the parent's matrix (pa pb pc pd) sends
 * its local direction, at unit length, with the y axis square to it
 * (mirrored when the parent is reflected); then the child's own scale and
 * shear apply. @hot
 */
function solveNoScale(
  local: Float64Array,
  world: Float64Array,
  o: number,
  pa: number,
  pb: number,
  pc: number,
  pd: number,
): void {
  const rotation = local[o + 2] ?? 0;
  const cos = dmath.cos(rotation);
  const sin = dmath.sin(rotation);
  let zx = pa * cos + pc * sin;
  let zy = pb * cos + pd * sin;
  const length = Math.sqrt(zx * zx + zy * zy);
  if (length > DEGENERATE_DIRECTION) {
    zx /= length;
    zy /= length;
  }
  const flip = pa * pd - pc * pb < 0 ? -1 : 1;
  const scaleX = local[o + 3] ?? 1;
  const shear = local[o + 5] ?? 0;
  world[o] = (shear === 0 ? 1 : dmath.cos(shear)) * scaleX;
  world[o + 1] = (shear === 0 ? shear : dmath.sin(shear)) * scaleX;
  world[o + 2] = 0;
  world[o + 3] = local[o + 4] ?? 1;
  premultiply(world, o, zx, zy, -zy * flip, zx * flip);
}

/**
 * Solves the bone at `o` under its solved parent at `p`, by inherit
 * `mode`; 'normal' takes the parent's whole matrix. @hot
 */
function solveChild(
  local: Float64Array,
  world: Float64Array,
  o: number,
  p: number,
  mode: number,
): void {
  const pa = world[p] ?? 1;
  const pb = world[p + 1] ?? 0;
  const pc = world[p + 2] ?? 0;
  const pd = world[p + 3] ?? 1;
  if (mode === INHERIT_CODE.noRotation)
    solveNoRotation(local, world, o, pa, pb, pc, pd);
  else if (mode === INHERIT_CODE.noScale)
    solveNoScale(local, world, o, pa, pb, pc, pd);
  else {
    localMatrix(local, world, o, 0);
    premultiply(world, o, pa, pb, pc, pd);
  }
  translate(local, world, o, p);
}

/** Solves bone `i` from its local channels and its solved parent. @hot */
function solveBone(
  r: Rig,
  local: Float64Array,
  world: Float64Array,
  i: number,
): void {
  const o = i * POSE_STRIDE;
  const parent = r.parent[i] ?? -1;
  if (parent >= 0) {
    solveChild(local, world, o, parent * POSE_STRIDE, r.inherit[i] ?? 0);
    return;
  }
  localMatrix(local, world, o, 0);
  world[o + 4] = local[o] ?? 0;
  world[o + 5] = local[o + 1] ?? 0;
}

/**
 * Solves bone `i` and every bone above it into `p.world` in rig space
 * (without the root affine), from the root down, so a constraint can read
 * their frames before solveWorld runs. @hot
 */
export function solveBranch(r: Rig, p: Pose, i: number): void {
  const parent = r.parent[i] ?? -1;
  if (parent >= 0) solveBranch(r, p, parent);
  solveBone(r, p.local, p.world, i);
}

/** Replaces every bone's world matrix with root times it. @hot */
function placeRoot(world: Float64Array, count: number, root: Affine): void {
  for (let o = 0; o < count * POSE_STRIDE; o += POSE_STRIDE) {
    const tx = world[o + 4] ?? 0;
    const ty = world[o + 5] ?? 0;
    premultiply(world, o, root.a, root.b, root.c, root.d);
    world[o + 4] = root.a * tx + root.c * ty + root.tx;
    world[o + 5] = root.b * tx + root.d * ty + root.ty;
  }
}

/**
 * Solves `p.world` from `p.local`: each bone after its parent, by its
 * inherit mode ('normal' takes the parent's whole matrix, 'noRotation' its
 * scale but not its rotation or reflection, 'noScale' its rotation and
 * reflection but not its scale or shear; every mode takes the parent's
 * position), then `root` places the whole rig, so it is never filtered by
 * an inherit mode (Fury's facing flip is a root with a = -1). @hot
 */
export function solveWorld(r: Rig, p: Pose, root: Affine): void {
  const count = r.parent.length;
  for (let i = 0; i < count; i += 1) solveBone(r, p.local, p.world, i);
  placeRoot(p.world, count, root);
}
