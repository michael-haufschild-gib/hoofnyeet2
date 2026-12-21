import {
  compileRig,
  composeSkin,
  type Rig,
  type Skin,
} from '../../../../../packages/rig/src/index';
import { headlinerRig } from '../../rigs/headliners/joints';
import { THRESHER } from '../../rigs/headliners/combine';
import type { BossActor } from '../../sim/content/bosses';
import type { Side } from '../../sim/types/types';
import { bookedBosses } from '../openers/booking';

const FRAMES = new Set(['0', '1', '2', '3', '4', '5']);
const BOOK = new Map<
  BossActor,
  { rig: Rig; skin: Skin; front: Side; period: number }
>();

/** One immutable rig and skin per performer, compiled on the first booking. */
export function headlinerAct(actor: BossActor) {
  const cached = BOOK.get(actor);
  if (cached) return cached;
  const plan = actor === 'baler' ? THRESHER : bookedBosses().plans[actor];
  const rig = compileRig(headlinerRig(plan), FRAMES);
  if (!rig.ok)
    throw new Error(
      '[AGENT FIX]: invalid act for ' + actor + ' ' + JSON.stringify(rig.error),
    );
  const made = {
    rig: rig.value,
    skin: composeSkin(rig.value, ['default']),
    front: plan.front,
    period: plan.period,
  };
  BOOK.set(actor, made);
  return made;
}
