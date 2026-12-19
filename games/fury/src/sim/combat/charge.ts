import {
  OLD_BILL,
  ORBITAL_STOP,
  SPECIAL_COST,
  type SpecialId,
} from '../types/special';
import type { FuryState, Note } from '../types/types';
import { bystander } from './slay';
import { survivingBosses } from './blast';
import { isSprung } from '../content/venues';

function freshKicks(s: FuryState) {
  const spent =
    s.meter.special?.atHit ??
    s.meter.guard?.atHit ??
    s.tally.lastSpecial?.atHit ??
    0;
  return s.tally.hits - spent;
}

/** The last second of cover can still spend the original five. New kicks count separately. */
export function specialCharge(s: FuryState) {
  return Math.min(SPECIAL_COST, freshKicks(s));
}

function hostile(e: Note) {
  return !bystander(e) && !isSprung(e.actor);
}

/** The last boss takes the remaining escort off stage with it, including scheduled arrivals. */
export function oppositionLeft(s: FuryState) {
  if (s.phase === 'boss') return survivingBosses(s) > 0;
  if (s.phase !== 'wave') return false;
  return (
    s.enemies.some((e) => !e.crossed && e.hp > 0 && hostile(e)) ||
    s.chart.some(hostile)
  );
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
  const paid = (s.tally.lastSpecial?.uses ?? 0) + ahead;
  const debut = s.tally.orbitalAt;
  const uses = paid - (s.tally.pastOrbitals ?? 0);
  if (debut === undefined || paid < debut) return ordinarySpecial(uses);
  const since = paid - debut;
  if (since === 0) return 'orbital';
  // A v4 laser already on the pad is good for one early show.
  if (s.stop < ORBITAL_STOP) return ordinarySpecial(uses - 1);
  if (since % (OLD_BILL + 1) === 0) return 'orbital';
  // Inserting a broadcast must never skip an act or erase its debut.
  return ordinarySpecial(uses - Math.ceil(since / (OLD_BILL + 1)));
}

function ordinarySpecial(uses: number) {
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
    !s.meter.special &&
    s.meter.refund !== 'banked' &&
    specialCharge(s) === SPECIAL_COST &&
    oppositionLeft(s)
  );
}

/** A fresh connection can also call the bank back from the crowd after a complete miss. */
export function creditSpecial(s: FuryState) {
  const returned = s.meter.refund === 'banked';
  if (s.meter.refund) delete s.meter.refund;
  if (!s.meter.special && (returned || freshKicks(s) === SPECIAL_COST))
    s.events.push({ type: 'special', stage: 'ready', id: nextSpecial(s) });
}

/** A single receipt covers the entire move, including a hit saved by its trailing guard. */
export function redeemSpecial(s: FuryState, atHit: number) {
  const last = s.tally.lastSpecial;
  if (last && last.atHit >= atHit) return false;
  if (s.stop < ORBITAL_STOP && s.tally.orbitalAt !== undefined) {
    s.tally.pastOrbitals = (s.tally.pastOrbitals ?? 0) + 1;
    delete s.tally.orbitalAt;
  }
  s.tally.lastSpecial = { atHit, uses: (last?.uses ?? 0) + 1 };
  return true;
}
