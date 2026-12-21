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
  organCart: ['cuckoo', 0.6, 0.6],
  floss: ['organCart', 0.504, 0.375],
  popcorn: ['floss', 0.48, 0.41],
  frostbite: ['popcorn', 0.51, 0.605],
  blender: ['frostbite', 0.508, 0.4],
  toasterBoss: ['blender', 0.535, 0.5],
  shitbeard: ['toasterBoss', 0.6, 0.6],
  maitre: ['shitbeard', 0.504, 0.59],
  widow: ['maitre', 0.49, 0.59],
  dove: ['widow', 0.49, 0.345],
  rites: ['dove', 0.56, 0.365],
  rent: ['cuckoo', 0.6, 0.6],
  sugar: ['rent', 0.502, 0.385],
  claw: ['sugar', 0.512, 0.4],
  postmaster: ['claw', 0.536, 0.59],
  ray: ['postmaster', 0.492, 0.4],
  exorcyst: ['ray', 0.514, 0.365],
  codfish: ['exorcyst', 0.565, 0.61],
  chef: ['codfish', 0.509, 0.59],
  granny: ['chef', 0.49, 0.4],
  forceps: ['granny', 0.504, 0.4],
  sphincter: ['forceps', 0.503, 0.41],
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

// The first strong attacks arrive 133–135 and 34–57 ms into these recordings at show pitch.
function preRoll(cue: Note[1]) {
  if (cue === 'vortex-suck') return 0.134;
  return cue === 'chipper-wet' ? 0.045 : 0;
}

/** Seconds from the original entrance to the start of an untrimmed recording. */
export function entranceDelay(
  turn: Turn | undefined,
  actor: BossActor,
  note: Note,
  span: number,
) {
  const [portion, cue] = note;
  if (!turn) return portion * span;
  const stage =
    turn[0] === actor ? turnPortion(portion, turn[1], turn[2]) : portion;
  return stage * span - preRoll(cue);
}
