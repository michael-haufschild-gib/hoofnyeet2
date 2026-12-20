import { CHORD_TICKS, powerHolds } from '../../sim/footwork';
import type { FuryState } from '../../sim/types/types';

/** A performed command carries the waiting bank's id for replay, never its effects. */
export function bankedAttack(s: FuryState) {
  const move = s.meter.special;
  return move?.footwork ? undefined : move;
}

/** Read the down edge that owns SPECIAL, or the next playable tap after this frame. */
export function powerLink(s: FuryState) {
  const press = s.meter.solo;
  if (!press) return powerHolds(s.footwork, s.step + 1, true);
  // An ordinary down before the last required kick can also be a miss.
  if (press.kind === 'miss')
    return powerHolds(s.footwork, press.untilTick - CHORD_TICKS);
  return press.kind !== 'gold';
}

/** Delay incidental headlines during a wave. The pose and guard can end in either order. */
export function castInSky(s: FuryState, performing = false) {
  if (s.phase !== 'wave') return null;
  const { special, guard } = s.meter;
  if (special?.footwork || performing) return 'command';
  if (special?.id === 'orbital') return 'orbital';
  return guard?.footwork && s.step < guard.untilTick ? 'command' : null;
}
