import { SPECIAL_COST, type SpecialId } from '../types/special';
import type { FuryState } from '../types/types';

/** Only one attack can be saved. Holding it never changes the sequence. */
export function specialCharge(s: FuryState) {
  const spent = s.meter.special?.atHit ?? s.tally.lastSpecial?.atHit ?? 0;
  return Math.min(SPECIAL_COST, s.tally.hits - spent);
}

const ORDER: readonly SpecialId[] = ['quake', 'dung', 'copter'];

/** The move the pony has banked, or is working towards. */
export function nextSpecial(s: FuryState) {
  return ORDER[(s.tally.lastSpecial?.uses ?? 0) % ORDER.length] ?? 'quake';
}

/** A full bank waits through the bus ride and the boss announcement. */
export function specialReady(s: FuryState) {
  return (
    (s.phase === 'wave' || s.phase === 'boss') &&
    !s.meter.special &&
    specialCharge(s) === SPECIAL_COST
  );
}

/** A single receipt covers the entire move, including a hit saved by its trailing guard. */
export function redeemSpecial(s: FuryState, atHit: number) {
  const last = s.tally.lastSpecial;
  if (last?.atHit === atHit) return false;
  s.tally.lastSpecial = { atHit, uses: (last?.uses ?? 0) + 1 };
  return true;
}
