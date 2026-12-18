import { SPECIAL_COST, type SpecialId } from '../types/special';
import type { FuryState } from '../types/types';

/** Only one attack can be saved. Holding it never changes the sequence. */
export function specialCharge(s: FuryState) {
  const spent = s.meter.special?.atHit ?? s.tally.lastSpecial?.atHit ?? 0;
  return Math.min(SPECIAL_COST, s.tally.hits - spent);
}

// Paid casts, never raw presses. A move held through a level or an Again
// stays exactly the same, even as the player's repertoire grows.
const SETS: readonly (readonly SpecialId[])[] = [
  ['quake', 'dung', 'copter'],
  ['quake', 'copter', 'trojan', 'dung'],
  ['napalm', 'dung', 'trojan', 'copter', 'quake'],
  ['bovine', 'quake', 'trojan', 'copter', 'napalm', 'dung'],
  ['runaway', 'quake', 'bovine', 'napalm', 'copter', 'trojan', 'dung'],
  ['gavel', 'copter', 'trojan', 'napalm', 'quake', 'runaway', 'bovine', 'dung'],
];
const FINALE: readonly SpecialId[] = [
  'cluck',
  'quake',
  'trojan',
  'dung',
  'napalm',
  'bovine',
  'copter',
  'runaway',
  'gavel',
];

/** The move the pony has banked, or is working towards. */
export function nextSpecial(s: FuryState, ahead = 0) {
  let uses = (s.tally.lastSpecial?.uses ?? 0) + ahead;
  let rounds = 1;
  for (const set of SETS) {
    const span = rounds * set.length;
    if (uses < span) return set[uses % set.length] ?? 'quake';
    uses -= span;
    rounds = Math.min(3, rounds + 1);
  }
  return FINALE[uses % FINALE.length] ?? 'cluck';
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
