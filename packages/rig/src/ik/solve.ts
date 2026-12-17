/**
 * solveIk: one bone, or a parent and child pair, turned so the chain's tip
 * reaches a target in rig space. It runs on local channels after sampling
 * and procedural layers and before solveWorld, solving the frames above the
 * chain and the target on the way.
 */

import { suggestName } from '../error.ts';
import { type Pose, POSE_STRIDE } from '../pose.ts';
import type { IkTable, Rig } from '../rig.ts';
import { solveBranch } from '../world.ts';
import { bendTwo } from './bend.ts';
import { aim, COLLAPSED, cosOf, read, sinOf } from './turn.ts';

function ikOf(r: Rig, name: string): IkTable {
  const ik = r.ik.get(name);
  if (ik !== undefined) return ik;
  throw new RangeError(
    `Rig '${r.id}' has no IK constraint '${name}': ${suggestName(name, [...r.ik.keys()])}`,
  );
}

function refuse(tx: number, ty: number, mix: number): never {
  throw new RangeError(
    `solveIk got target (${tx}, ${ty}) and mix ${mix}: aim at a finite point in rig space, with a mix from 0 (the pose as it is) to 1 (the rig's own mix).`,
  );
}

/** The determinant of the solved frame at `q` in `world`. @hot */
function determinant(world: Float64Array, q: number): number {
  return (
    read(world, q) * read(world, q + 3) -
    read(world, q + 1) * read(world, q + 2)
  );
}

/**
 * Coordinate `axis` (0 for x, 1 for y) of rig-space point (x, y) in the
 * axes of the solved frame at `q`, whose determinant is `det`. @hot
 */
function inFrame(
  world: Float64Array,
  q: number,
  det: number,
  x: number,
  y: number,
  axis: number,
): number {
  const rx = x - read(world, q + 4);
  const ry = y - read(world, q + 5);
  if (axis === 0)
    return (read(world, q + 3) * rx - read(world, q + 2) * ry) / det;
  return (read(world, q) * ry - read(world, q + 1) * rx) / det;
}

/** Puts bone `target`'s origin at (tx, ty) in rig space, through its parent's frame. @hot */
function placeTarget(
  r: Rig,
  p: Pose,
  target: number,
  tx: number,
  ty: number,
): void {
  const o = target * POSE_STRIDE;
  const parent = r.parent[target] ?? -1;
  if (parent < 0) {
    p.local[o] = tx;
    p.local[o + 1] = ty;
    return;
  }
  solveBranch(r, p, parent);
  const q = parent * POSE_STRIDE;
  const det = determinant(p.world, q);
  if (Math.abs(det) < COLLAPSED) return;
  p.local[o] = inFrame(p.world, q, det, tx, ty, 0);
  p.local[o + 1] = inFrame(p.world, q, det, tx, ty, 1);
}

/** Aims one bone's x axis along (dx, dy), its parent's axes, by `mix`. @hot */
function aimOne(
  local: Float64Array,
  o: number,
  dx: number,
  dy: number,
  mix: number,
): void {
  const scaleX = read(local, o + 3);
  const shear = read(local, o + 5);
  aim(local, o, cosOf(shear) * scaleX, sinOf(shear) * scaleX, dx, dy, mix);
}

/**
 * Turns constraint `ik`'s chain toward (tx, ty) in rig space, by `mix`:
 * the target in the first bone's parent's axes, from the first bone's
 * origin. A collapsed parent frame leaves the chain as it is. @hot
 */
function solveChain(
  r: Rig,
  p: Pose,
  ik: IkTable,
  tx: number,
  ty: number,
  mix: number,
): void {
  const o = ik.first * POSE_STRIDE;
  const parent = r.parent[ik.first] ?? -1;
  let dx = tx - read(p.local, o);
  let dy = ty - read(p.local, o + 1);
  if (parent >= 0) {
    solveBranch(r, p, parent);
    const q = parent * POSE_STRIDE;
    const det = determinant(p.world, q);
    if (Math.abs(det) < COLLAPSED) return;
    dx = inFrame(p.world, q, det, tx, ty, 0) - read(p.local, o);
    dy = inFrame(p.world, q, det, tx, ty, 1) - read(p.local, o + 1);
  }
  if (ik.second < 0) aimOne(p.local, o, dx, dy, mix);
  else bendTwo(r, p.local, ik, dx, dy, mix);
}

/**
 * Solves IK constraint `ik` toward (tx, ty), px in rig space (the axes
 * solveWorld's root affine then places, where the root bone's x and y are
 * measured). The constraint's target bone moves to (tx, ty); then a single
 * bone turns its x axis at it, and a pair folds on its bend's side and
 * turns so the second bone's tip lands on it, under any scale or shear.
 * Out of reach, the pair takes its longest or shortest reach and points the
 * tip at the target: straight or fully folded, unless the first bone's own
 * scale is uneven or sheared, which can reach further part way through the
 * fold or come closer than fully folded. Where several folds land the tip,
 * it takes the one nearest the longest reach. Lengths stay as the pose has
 * them: IK only turns bones. The solved rotations blend over the pose's,
 * the short way round, by the constraint's mix times `mix` (0 to 1).
 * Writes local channels; the world matrices it solves on the way are rig
 * space scratch, so run solveWorld after the last constraint. Throws a
 * RangeError for a constraint the rig does not have, a target that is not
 * finite or a mix outside 0..1. @hot
 */
export function solveIk(
  r: Rig,
  p: Pose,
  ik: string,
  tx: number,
  ty: number,
  mix: number,
): void {
  if (!(Number.isFinite(tx) && Number.isFinite(ty) && mix >= 0 && mix <= 1))
    refuse(tx, ty, mix);
  const constraint = ikOf(r, ik);
  placeTarget(r, p, constraint.target, tx, ty);
  const weight = constraint.mix * mix;
  if (weight > 0) solveChain(r, p, constraint, tx, ty, weight);
}
