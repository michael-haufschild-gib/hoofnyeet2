import { OLD_BILL, type SpecialId } from '../sim/types/special';
import type { Tally } from '../sim/types/types';

// Version six printed the same line-up on every ticket. Honor the one already on the pad.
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

/** Recover a partially or fully earned attack from a pre-draw checkpoint. */
export function printedSpecial(tally: Tally) {
  const paid = tally.lastSpecial?.uses ?? 0;
  const debut = tally.orbitalAt;
  const uses = paid - (tally.pastOrbitals ?? 0);
  if (debut === undefined || paid < debut) return ordinarySpecial(uses);
  const since = paid - debut;
  if (since % (OLD_BILL + 1) === 0) return 'orbital';
  return ordinarySpecial(uses - Math.ceil(since / (OLD_BILL + 1)));
}
