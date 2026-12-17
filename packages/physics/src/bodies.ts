/**
 * Rapier descriptions of bodies, colliders and joints, built from the
 * package's px descs and checked first, so a bad desc throws before the
 * world changes.
 */

import {
  ActiveEvents,
  ColliderDesc,
  JointData,
  RigidBodyDesc,
  type RigidBody,
} from '@dimforge/rapier2d-deterministic-compat';
import { finite, positive } from './options.ts';
import type { BodyDesc, BodyShape, JointDesc } from './types.ts';

/** The rigid body of a desc, in metres. */
export function rigidBodyDesc(d: BodyDesc, unit: number): RigidBodyDesc {
  const vx = d.vx ?? 0;
  const vy = d.vy ?? 0;
  const spin = d.spin ?? 0;
  finite('a body desc', d.x, d.y, d.angle, vx, vy, spin);
  // Rapier keeps a fixed body's velocity and reports it, though the body
  // never moves, so contacts with it would close at a speed it never has.
  if (d.kind === 'fixed' && (vx !== 0 || vy !== 0 || spin !== 0))
    throw new RangeError(
      `[AGENT FIX]: @kiln/physics body: a fixed body never moves, so give it no vx, vy or spin, not ${vx}, ${vy}, ${spin}; spawn a kinematic body for one that keeps a set velocity.`,
    );
  const kind =
    d.kind === 'dynamic'
      ? RigidBodyDesc.dynamic()
      : d.kind === 'kinematic'
        ? RigidBodyDesc.kinematicVelocityBased()
        : RigidBodyDesc.fixed();
  return kind
    .setTranslation(d.x / unit, d.y / unit)
    .setRotation(d.angle)
    .setLinvel(vx / unit, vy / unit)
    .setAngvel(spin);
}

/**
 * The thinnest hull, as its width across its longest chord over that
 * chord's length. Rapier fails to build hulls under about 0.005 and traps
 * on coincident points, so thinner ones are refused before they reach it.
 */
const MIN_HULL_SPREAD = 0.02;

/** Width of the points across their longest chord over its length; 0 for one spot. */
function spreadOf(points: readonly number[]): number {
  const n = points.length / 2;
  const x = (i: number) => points[2 * i] ?? 0;
  const y = (i: number) => points[2 * i + 1] ?? 0;
  let a = 0;
  let b = 0;
  let longest = 0;
  for (let i = 0; i < n; i += 1)
    for (let j = i + 1; j < n; j += 1) {
      const dx = x(j) - x(i);
      const dy = y(j) - y(i);
      if (dx * dx + dy * dy <= longest) continue;
      a = i;
      b = j;
      longest = dx * dx + dy * dy;
    }
  if (longest === 0) return 0;
  let widest = 0;
  for (let k = 0; k < n; k += 1) {
    const cross = (x(b) - x(a)) * (y(k) - y(a)) - (y(b) - y(a)) * (x(k) - x(a));
    widest = Math.max(widest, Math.abs(cross));
  }
  return widest / longest;
}

/** A convex hull of px points, in metres; throws for a degenerate one. */
function hullDesc(points: readonly number[], unit: number): ColliderDesc {
  if (points.length < 6 || points.length % 2 !== 0)
    throw new RangeError(
      `[AGENT FIX]: @kiln/physics hull: give at least three points as x0, y0, x1, y1, ..., not ${points.length} numbers.`,
    );
  finite('hull points', ...points);
  if (spreadOf(points) < MIN_HULL_SPREAD)
    throw new RangeError(
      `[AGENT FIX]: @kiln/physics hull: the points lie on or near one line; a hull must be at least ${MIN_HULL_SPREAD * 100}% as wide as it is long.`,
    );
  const desc = ColliderDesc.convexHull(
    Float32Array.from(points, (n) => n / unit),
  );
  if (desc === null)
    throw new RangeError(
      '[AGENT FIX]: @kiln/physics hull: Rapier found no hull in these points.',
    );
  return desc;
}

/** The collider outline of a shape, in metres. */
function shapeDesc(shape: BodyShape, unit: number): ColliderDesc {
  if (shape.type === 'hull') return hullDesc(shape.points, unit);
  if (shape.type === 'box') {
    positive(shape.w, 'box w');
    positive(shape.h, 'box h');
    return ColliderDesc.cuboid(shape.w / 2 / unit, shape.h / 2 / unit);
  }
  positive(shape.r, 'capsule r');
  if (!(shape.h >= 2 * shape.r))
    throw new RangeError(
      `[AGENT FIX]: @kiln/physics capsule: h is the length from cap to cap, so it must be at least 2r (${2 * shape.r}), not ${shape.h}.`,
    );
  return ColliderDesc.capsule((shape.h / 2 - shape.r) / unit, shape.r / unit);
}

/** The collider of a desc on its layer's InteractionGroups, reporting contacts. */
export function colliderDesc(
  d: BodyDesc,
  unit: number,
  groups: number,
): ColliderDesc {
  const density = d.density ?? 1;
  positive(density, 'density');
  return shapeDesc(d.shape, unit)
    .setDensity(density)
    .setCollisionGroups(groups)
    .setActiveEvents(ActiveEvents.COLLISION_EVENTS);
}

/**
 * The Rapier joint of a desc between bodies a and b, in metres. Rapier's
 * revolute JointData drops its limits, so the world sets them on the joint
 * it creates; this only checks them.
 */
export function jointData(
  d: JointDesc,
  a: RigidBody,
  b: RigidBody,
  unit: number,
): JointData {
  finite('joint anchors', ...d.anchorA, ...d.anchorB);
  const anchorA = { x: d.anchorA[0] / unit, y: d.anchorA[1] / unit };
  const anchorB = { x: d.anchorB[0] / unit, y: d.anchorB[1] / unit };
  if (d.limits !== undefined) checkLimits(d.kind, d.limits);
  return d.kind === 'fixed'
    ? JointData.fixed(anchorA, 0, anchorB, a.rotation() - b.rotation())
    : JointData.revolute(anchorA, anchorB);
}

/** Throws unless the limits are a finite [min, max] on a revolute joint. */
function checkLimits(
  kind: JointDesc['kind'],
  [min, max]: readonly [number, number],
): void {
  if (kind === 'fixed')
    throw new RangeError(
      '[AGENT FIX]: @kiln/physics joint: limits apply to revolute joints only.',
    );
  finite('joint limits', min, max);
  if (min > max)
    throw new RangeError(
      `[AGENT FIX]: @kiln/physics joint: limits are [min, max], not [${min}, ${max}].`,
    );
}
