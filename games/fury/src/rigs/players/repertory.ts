import type {
  RigDef,
  RigId,
  Timeline,
} from '../../../../../packages/rig/src/index';
import type { Side } from '../../sim/types/types';
import {
  castRig,
  castSocket,
  strokeClip,
  type CastJoint,
  type CastPin,
} from '../joints';

/** All lengths are per 100 units of standing height. The floor is 47 below the origin. */
export interface PlayerPlan {
  readonly id: RigId;
  readonly facing: Side;
  readonly joints: readonly CastJoint[];
  /** A point on the part that meets Buttercup first. */
  readonly contact: CastPin;
  /** Top of the moving head or cargo when this actor wears the tin. */
  readonly crown?: CastPin;
  /** Throwers let go of their ammunition at this point on the firing bone. */
  readonly muzzle?: CastPin;
  /** Runners plant their feet by distance. Loose appendages keep moving during a hover. */
  readonly cycle: { stride: number } | { period: number };
  readonly run: readonly Timeline[];
  /** How the charge changes between entering a phone screen and reaching a hoof. */
  readonly near: readonly Timeline[];
  /** Poses around a flip or through damage, sampled on the action's own clock. */
  readonly reaction?: readonly Timeline[];
}

/** A small cast member, with separate tracks for locomotion, expression and contact. */
export function playerRig(plan: PlayerPlan): RigDef {
  const { run, near, reaction } = plan;
  return castRig(
    plan.id,
    plan.joints,
    {
      run: strokeClip(run),
      near: strokeClip(near),
      ...(reaction ? { reaction: strokeClip(reaction) } : {}),
    },
    {
      flank: castSocket(plan.contact),
      ...(plan.crown ? { crown: castSocket(plan.crown) } : {}),
      ...(plan.muzzle ? { muzzle: castSocket(plan.muzzle) } : {}),
    },
  );
}
