import { random, stream } from '../../../../packages/core/src/index';
import {
  CLUCK_AT,
  OLD_BILL,
  ORBITAL_STOP,
  regularSpecials,
  SPECIAL_POOL,
  type SpecialId,
} from '../sim/types/special';
import type { Checkpoint, Tally } from '../sim/types/types';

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

// An unprinted bank had no previous move to take out of the draw.
function earlierDraw(
  seed: number,
  paid: number,
  ordinary: number,
  laser: boolean,
) {
  let regular = 3;
  for (const debut of [5, 11, 26, 44, 65, CLUCK_AT]) {
    if (ordinary < debut) break;
    if (ordinary === debut) return SPECIAL_POOL[regular] ?? 'quake';
    regular++;
  }
  const roll = random(stream(seed, 'fury:special', paid >>> 0).s)();
  const pick = Math.floor(roll * (regular + Number(laser)));
  return pick === regular ? 'orbital' : (SPECIAL_POOL[pick] ?? 'quake');
}

/** An empty v6 meter could earn a bank after upgrade without ever writing its seeded draw. */
export function restoreUnprintedSpecial({ seed, stop, tally }: Checkpoint) {
  const receipt = tally.lastSpecial;
  if (!receipt || tally.drawnSpecial || tally.hits === receipt.atHit) return;
  const slot = tally.orbitalAt;
  if (slot === receipt.uses) return;
  const seen = slot !== undefined && receipt.uses > slot;
  const ordinary = receipt.uses - (tally.pastOrbitals ?? 0) - Number(seen);
  if (ordinary < 3 || ordinary > CLUCK_AT) return;
  tally.drawnSpecial = earlierDraw(
    seed,
    receipt.uses,
    ordinary,
    seen && stop >= ORBITAL_STOP,
  );
}

/** A checkpoint can carry its draw, but never a locked act or an alternative to the debut. */
export function restorePrintedSpecial(
  tally: Tally,
  source: object,
  stop: number,
) {
  const raw: unknown = Reflect.get(source, 'drawnSpecial');
  const id = SPECIAL_POOL.find((move) => move === raw);
  if (!id || !tally.hits) return;
  if (hasDraw(tally, stop, id)) tally.drawnSpecial = id;
}

function hasDraw(tally: Tally, stop: number, id: SpecialId) {
  const paid = tally.lastSpecial?.uses ?? 0;
  const debut = tally.orbitalAt;
  const seen = debut !== undefined && paid > debut;
  const receipts = paid - (tally.pastOrbitals ?? 0) - Number(seen);
  return id === 'orbital'
    ? paid === debut || (seen && stop >= ORBITAL_STOP)
    : paid !== debut && SPECIAL_POOL.indexOf(id) < regularSpecials(receipts);
}
