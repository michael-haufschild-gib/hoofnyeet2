import type { ActorId } from '../content/roster';
import { BACK_ROW } from '../gear/crew';
import { REACH } from '../tuning';
import type { Enemy, FuryState, Side } from '../types/types';
import { bystander, wheelPassenger } from './slay';

/** A shadow reaches the crowd behind the strike without touching the skill tests or skipping a boss. */
export function underHooves(e: Enemy) {
  if (!wheelPassenger(e)) return false;
  return (
    !e.crossed && e.path.type !== 'arc' && e.path.type !== 'hold' && e.y < 130
  );
}

/** A bank on its own must never launch a shadow at the queue behind it. */
export function echoKick(s: FuryState, side: Side, first: Enemy) {
  if (!bystander(first)) throwHooves(s, side, first.actor, 'shadow');
}

function throwHooves(
  s: FuryState,
  side: Side,
  actor: ActorId,
  kind: 'wheel' | 'shadow',
) {
  const d = kind === 'shadow' ? REACH * s.mods.reach * 1.5 : 60;
  if (
    !s.enemies.some(
      (e) => e.side === side && e.d > d && e.d <= BACK_ROW && underHooves(e),
    )
  )
    return;
  const uid = ++s.uid;
  s.missiles.push({
    uid,
    side,
    kind,
    d,
    end: BACK_ROW,
    actor,
    chain: 0,
    big: false,
    pierce: kind === 'shadow' ? 2 : 3,
    cause: 'rampage',
    bounced: true,
  });
  s.events.push({ type: 'launch', uid, kind, side });
}

/** Empty halves break apart in the air. Only a loaded lane gets a drive. */
export function splitWheel(s: FuryState) {
  const actor = s.meter.passenger;
  if (!actor) return;
  delete s.meter.passenger;
  throwHooves(s, -1, actor, 'wheel');
  throwHooves(s, 1, actor, 'wheel');
}
