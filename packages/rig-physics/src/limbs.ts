/**
 * Limbs: the rigid body each bone with a RigDef.physics entry becomes, laid
 * out from a solved pose. A box or capsule is centred on its bone's middle
 * and spans the bone; a hull is the bone's hull attachment, centred on its
 * centre of area. Every body turns BODY_TURN from its bone.
 */

import { dmath } from '@kiln/core';
import type { BodyDesc, BodyShape } from '@kiln/physics';
import { type PhysicsDef, POSE_STRIDE, type Rig } from '@kiln/rig';
import { axisAngle, BODY_TURN, boneToWorld, wrapAngle } from './frames.ts';
import { hullCentroid } from './hull.ts';

/** A body's centre (px) and angle (radians) in one pose. */
export interface Placement {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
}

/** What a limb's body is centred on, in its bone's axes, and its hull's points there (null for a box or capsule). */
interface LimbOutline {
  readonly centre: readonly [number, number];
  readonly hull: readonly number[] | null;
}

/** What a ragdoll needs of its spec to lay out a body. */
interface LimbSpec<L extends string> {
  readonly layer: L;
  readonly thickness: number;
}

/** The points of the hull attachment `hull` on a slot of bone `bone`, from the first skin that holds it. */
function hullPoints(r: Rig, bone: string, hull: string): readonly number[] {
  const slots = r.def.slots.filter((s) => s.bone === bone).map((s) => s.name);
  for (const skin of Object.values(r.def.skins))
    for (const slot of slots) {
      const held = skin[slot]?.[hull];
      if (held?.type === 'hull') return held.points;
    }
  throw new RangeError(
    `[AGENT FIX]: rig '${r.id}' gives bone '${bone}' the hull '${hull}', but no skin holds a hull attachment of that name on its slots; compileRig refuses such a rig, so compile it before making a ragdoll.`,
  );
}

/** Where bone `bone`'s body is centred, in its axes, and its hull there. */
function limbOutline(r: Rig, bone: number, def: PhysicsDef): LimbOutline {
  if (def.shape !== 'hull' || def.hull === undefined)
    return { centre: [(r.length[bone] ?? 0) / 2, 0], hull: null };
  const points = hullPoints(r, r.bones[bone] ?? '', def.hull);
  return { centre: hullCentroid(points), hull: points };
}

/** Bone `bone`'s body in `world`: its outline's centre, and the bone's angle turned by BODY_TURN. */
function placementIn(
  world: Float64Array,
  bone: number,
  outline: LimbOutline,
): Placement {
  const o = bone * POSE_STRIDE;
  const at = new Float64Array(2);
  boneToWorld(world, o, outline.centre[0], outline.centre[1], at);
  return {
    x: at[0] ?? 0,
    y: at[1] ?? 0,
    angle: axisAngle(world, o) + BODY_TURN,
  };
}

/**
 * A hull's points (bone axes) about `centre`, through bone matrix `o`'s
 * scale, shear and mirror, turned into the frame of a body at `angle`.
 */
function hullShape(
  world: Float64Array,
  o: number,
  hull: readonly number[],
  centre: readonly [number, number],
  angle: number,
): BodyShape {
  const [a, b, c, d] = [
    world[o] ?? 1,
    world[o + 1] ?? 0,
    world[o + 2] ?? 0,
    world[o + 3] ?? 1,
  ];
  const cos = dmath.cos(angle);
  const sin = dmath.sin(angle);
  const points: number[] = [];
  for (let i = 0; i + 1 < hull.length; i += 2) {
    const x = (hull[i] ?? 0) - centre[0];
    const y = (hull[i + 1] ?? 0) - centre[1];
    const wx = a * x + c * y;
    const wy = b * x + d * y;
    points.push(cos * wx + sin * wy, -sin * wx + cos * wy);
  }
  return { type: 'hull', points };
}

function refuseLength(r: Rig, bone: number, shape: string): never {
  throw new RangeError(
    `[AGENT FIX]: bone '${r.bones[bone] ?? ''}' of rig '${r.id}' is a ${shape} body but has length 0 in this pose, so its body would have no length: give the bone a length, or make its body a hull.`,
  );
}

/**
 * The collider of bone `bone`'s body in `world`, sized by the pose: a
 * box `thickness` px across by the bone's length, a capsule as thick
 * whose caps are centred on the bone's ends, or the hull's points moved
 * into the body's frame (turned by -`angle` about the centre).
 */
function limbShape(
  r: Rig,
  bone: number,
  def: PhysicsDef,
  world: Float64Array,
  outline: LimbOutline,
  thickness: number,
  angle: number,
): BodyShape {
  if (outline.hull !== null)
    return hullShape(
      world,
      bone * POSE_STRIDE,
      outline.hull,
      outline.centre,
      angle,
    );
  const o = bone * POSE_STRIDE;
  const [a, b, c, d] = [
    world[o] ?? 1,
    world[o + 1] ?? 0,
    world[o + 2] ?? 0,
    world[o + 3] ?? 1,
  ];
  const length = (r.length[bone] ?? 0) * Math.sqrt(a * a + b * b);
  if (!(length > 0)) refuseLength(r, bone, def.shape);
  const across = thickness * Math.sqrt(c * c + d * d);
  return def.shape === 'box'
    ? { type: 'box', w: across, h: length }
    : { type: 'capsule', r: across / 2, h: length + across };
}

/**
 * The dynamic body of bone `bone` launched from `now`, with the velocity
 * that carried it from `prev`, a physics step of `dtS` seconds earlier:
 * (now - prev) / dtS for its centre and its angle (the short way round).
 */
export function limbDesc<L extends string>(
  r: Rig,
  bone: number,
  def: PhysicsDef,
  poses: {
    readonly now: Float64Array;
    readonly prev: Float64Array;
    readonly dtS: number;
  },
  spec: LimbSpec<L>,
): { readonly desc: BodyDesc<L>; readonly at: Placement } {
  const outline = limbOutline(r, bone, def);
  const at = placementIn(poses.now, bone, outline);
  const before = placementIn(poses.prev, bone, outline);
  const desc: BodyDesc<L> = {
    kind: 'dynamic',
    x: at.x,
    y: at.y,
    angle: at.angle,
    vx: (at.x - before.x) / poses.dtS,
    vy: (at.y - before.y) / poses.dtS,
    spin: wrapAngle(at.angle - before.angle) / poses.dtS,
    layer: spec.layer,
    density: def.density ?? 1,
    shape: limbShape(
      r,
      bone,
      def,
      poses.now,
      outline,
      spec.thickness,
      at.angle,
    ),
  };
  return { desc, at };
}
