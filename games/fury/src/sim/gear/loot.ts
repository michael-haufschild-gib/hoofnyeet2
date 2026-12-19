import { dmath } from '../../../../../packages/core/src/index';
import { firstFitting } from '../chart/opening';
import { overtime } from '../content/realms';
import { draws } from '../draws';
import { canTakePerk, PERK_IDS, type PerkId } from '../types/perk-ids';
import type { FuryState } from '../types/types';
import { hireCrew } from './crew';
import { perkOffer } from './perks';

/** Overtime turns off all healing, helmets and revives, even on old saves. */
export function retiredPerk(id: PerkId, late: boolean) {
  return (
    late &&
    (id === 'defib' ||
      id === 'helmet' ||
      id === 'cupid' ||
      id === 'tailwind' ||
      id === 'lifering')
  );
}

// A Season Ticket takes effect one shop later. A fourth empty slot is no prize.
function fourthChoice(s: FuryState, arrival: PerkId[]) {
  const next = s.stop + 2;
  const late = overtime(s.route, next);
  const held: PerkId[] = [...arrival, 'discount'];
  hireCrew(held, next);
  return (
    PERK_IDS.filter((id) => !retiredPerk(id, late) && canTakePerk(held, id))
      .length >= 4
  );
}

function deck(s: FuryState) {
  const arrival = [...s.perks];
  hireCrew(arrival, s.stop + 1);
  const late = overtime(s.route, s.stop + 1);
  const roll = draws(s.seed, 'fury:offer', s.stop, 0);
  const cards = perkOffer(arrival, roll, PERK_IDS.length).filter((id) =>
    id === 'discount' ? fourthChoice(s, arrival) : !retiredPerk(id, late),
  );
  const first = firstFitting(s);
  return first
    ? [...first, ...cards.filter((id) => !first.includes(id))]
    : cards;
}

/** A seeded deck per stop lets replays recover every page without storing discarded cards. */
export function perkTray(s: FuryState, page: number) {
  const size = s.mods.choices;
  return deck(s).slice(page * size, (page + 1) * size);
}

/** Quote only unseen prizes. An empty deck closes the till. */
export function nextBribe(s: FuryState) {
  if (s.phase !== 'pick') return null;
  const fresh = perkTray(s, s.rerolls + 1);
  if (fresh.length === 0) return null;
  return { fresh, cost: 10 * dmath.ipow(2, s.rerolls) };
}
