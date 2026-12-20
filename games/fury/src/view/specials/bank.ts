import type { FuryState } from '../../sim/types/types';

/** A performed command carries the waiting bank's id for replay, never its effects. */
export function bankedAttack(s: FuryState) {
  const move = s.meter.special;
  return move?.footwork ? undefined : move;
}
