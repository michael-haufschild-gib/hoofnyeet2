import { OPENING_MARKS as MARK } from './rigs/headliners/marks';
import type { ENTRANCE_SOUNDS } from './audio/entrances';
import { BARREL_LIFT } from './sim/combat/supers';
import type { BossActor } from './sim/content/bosses';
import { bossAt, sunStop, type RealmId } from './sim/content/realms';
import { venueAt } from './sim/content/venues';
import { districtOf } from './sim/content/worlds';

type Turn = readonly [guest: BossActor, authored: number, performed: number];

// Key each reply by the booked lead. The first attack already has the stage
// to itself on three bills, including the Organ Cart's wet crunch.
const TURNS: Partial<Record<BossActor, Turn>> = {
  organCart: ['cuckoo', MARK.cuckoo.second, 0.6],
  floss: ['organCart', MARK.organCart.mince, 0.375],
  popcorn: ['floss', MARK.floss.drill, 0.41],
  frostbite: ['popcorn', MARK.popcorn.wig, 0.605],
  blender: ['frostbite', MARK.frostbite.slice, 0.4],
  toasterBoss: ['blender', MARK.blender.crack, 0.5],
  shitbeard: ['toasterBoss', MARK.toasterBoss.leg, 0.6],
  maitre: ['shitbeard', MARK.shitbeard.wheel, 0.59],
  widow: ['maitre', MARK.maitre.bite, 0.59],
  dove: ['widow', MARK.widow.grill, 0.345],
  rites: ['dove', MARK.dove.sheet, 0.365],
  rent: ['cuckoo', MARK.cuckoo.second, 0.6],
  sugar: ['rent', MARK.rent.tooth, 0.385],
  claw: ['sugar', MARK.sugar.stick, 0.4],
  postmaster: ['claw', MARK.claw.talon, 0.59],
  ray: ['postmaster', MARK.postmaster.parcel, 0.4],
  exorcyst: ['ray', MARK.ray.feather, 0.365],
  codfish: ['exorcyst', MARK.exorcyst.shroud, 0.61],
  chef: ['codfish', MARK.codfish.guppy, 0.59],
  granny: ['chef', MARK.chef.yolk, 0.4],
  forceps: ['granny', MARK.granny.glove, 0.4],
  sphincter: ['forceps', MARK.forceps.shin, 0.41],
};

/** Keep a surviving guest on its first clock even when the lead vanishes between draws. */
export function openingTurn(s: { stop: number; route: readonly RealmId[] }) {
  const { route, stop } = s;
  if (stop < 34 || sunStop(route, stop)) return;
  const mark = TURNS[bossAt(route, stop).actor];
  if (!mark) return;
  // After a Sun the guest is the last venue's ordinary actor.
  const last = venueAt(route, stop - 1);
  const guest =
    districtOf(last.id) === 'clock' ? 'cuckoo' : bossAt(route, stop - 1).actor;
  return guest === mark[0] ? mark : undefined;
}

/** Map the performance and its score in opposite directions. Both meet before a live round rises. */
export function turnPortion(t: number, from: number, to: number) {
  if (t >= BARREL_LIFT || from === to) return t;
  if (t <= from) return (t / from) * to;
  return to + ((t - from) * (BARREL_LIFT - to)) / (BARREL_LIFT - from);
}

type Note = (typeof ENTRANCE_SOUNDS)[BossActor][number];

// Time to the recorded attack at show pitch, after the bank removes codec padding.
const LEAD: Partial<Record<Note[1], number>> = {
  'vortex-suck': 0.134,
  'chipper-wet': 0.045,
  'encore-glass': 0.026,
  'bell-hammer': 0.015,
};

/** Seconds from the original entrance to the start of an untrimmed recording. */
export function entranceDelay(
  turn: Turn | undefined,
  actor: BossActor,
  note: Note,
  span: number,
) {
  const [portion, cue] = note;
  const stage =
    turn?.[0] === actor ? turnPortion(portion, turn[1], turn[2]) : portion;
  return stage * span - (LEAD[cue] ?? 0);
}
