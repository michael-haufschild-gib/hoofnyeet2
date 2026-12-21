import type {
  RigDef,
  RigId,
  Timeline,
} from '../../../../../packages/rig/src/index';
import type { Side } from '../../sim/types/types';
import {
  type CastJoint,
  type CastPin,
  castRig,
  castSocket,
  strokeClip,
} from '../joints';

/**
 * All tracks run on the action’s own clock. In pitch the ball leaves at
 * 0.65. In charge the actor sets off at 0.32, reaching Buttercup at 1.
 * Feed and flank are the ball grip and a point just inside the striking face.
 */
export interface HeadlinerPlan {
  readonly id: RigId;
  readonly front: Side;
  readonly joints: readonly CastJoint[];
  readonly feed: CastPin;
  /** A second barrel for the first shot in a pair. */
  readonly feed2?: CastPin;
  readonly flank: CastPin;
  /** Where the actor takes a return shot. The flank is at ground level on most rigs. */
  readonly bullseye: CastPin;
  /** One idle cycle in seconds. Duets keep their actors’ individual rhythms. */
  readonly period: number;
  /** Loose fittings and nervous tics that get worse as the fight goes on. */
  readonly wear: readonly Timeline[];
  /** The opening three beats, before the first release. */
  readonly entrance?: readonly Timeline[];
  readonly idle: readonly Timeline[];
  /** A free prop between cues. It yields to the real handoff, lunge and recoil. */
  readonly perch?: readonly Timeline[];
  readonly pitch: readonly Timeline[];
  readonly charge: readonly Timeline[];
  readonly struck: readonly Timeline[];
}

/** The rig definition for a headliner in its native orientation, rooted at the ground. */
export function headlinerRig(plan: HeadlinerPlan): RigDef {
  return castRig(
    plan.id,
    plan.joints,
    {
      idle: strokeClip(plan.idle),
      ...(plan.perch ? { perch: strokeClip(plan.perch) } : {}),
      wear: strokeClip(plan.wear),
      ...(plan.entrance ? { entrance: strokeClip(plan.entrance) } : {}),
      pitch: strokeClip(plan.pitch),
      charge: strokeClip(plan.charge),
      struck: strokeClip(plan.struck),
    },
    {
      feed: castSocket(plan.feed),
      ...(plan.feed2 ? { feed2: castSocket(plan.feed2) } : {}),
      flank: castSocket(plan.flank),
      bullseye: castSocket(plan.bullseye),
    },
  );
}
