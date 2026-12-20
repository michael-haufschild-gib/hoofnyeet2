import { hasAct } from '../content/bosses';
import { ACTORS, isBank, type ActorId } from '../content/roster';
import {
  PHASE_TIME,
  DISCO_FACTOR,
  GLAZE_CAP,
  RAMPAGE_TIME,
  STEP,
} from '../tuning';
import type { PerkId } from './perk-ids';

/** Only unspent ticks travel. Honey already used still counts against the cap. */
export interface RunningRampage {
  readonly ticks: number;
  readonly stretch: number;
  readonly passenger?: ActorId;
}

function inCast(id: unknown): id is ActorId {
  return typeof id === 'string' && Object.hasOwn(ACTORS, id);
}

/** A loaded wheel carries a cast member, never a headliner or bank. */
export function isRampagePassenger(id: unknown): id is ActorId {
  return inCast(id) && id !== 'sun' && !hasAct(id) && !isBank(id);
}

/** A start on the winning tick banks a gauge instead, so at least one fight tick was spent. */
export function longestOpening(
  perks: readonly PerkId[],
  stretch: number,
  base = RAMPAGE_TIME,
) {
  if (stretch > (perks.includes('honey') ? GLAZE_CAP : 0)) return 0;
  const duration = base * (perks.includes('disco') ? DISCO_FACTOR : 1);
  return (
    Math.round(
      (duration + stretch - PHASE_TIME.clear - PHASE_TIME.travel) / STEP,
    ) - 1
  );
}
