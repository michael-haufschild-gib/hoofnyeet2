import { CIRCUIT } from '../content/worlds';
import { earnedStanding } from '../types/career';
import { isGadget } from '../types/perk-ids';
import {
  overtime,
  REALMS,
  realmAt,
  sunStop,
  type RealmId,
} from '../content/realms';
import type { FuryState } from '../types/types';
import { hatsWorn, MAX_HATS } from './rank';
import { gradeId, souvenirsIn, stampId, type StampId } from './tour';

/** True once the run has done it; `cleared` when a boss has just died. */
type Deed = (s: FuryState, cleared: boolean) => boolean;

/**
 * One line on the rap sheet. `cell` is its picture on
 * /arcade/arcade-icons.webp, counted left to right, top to bottom.
 */
function feat<Id extends string>(
  id: Id,
  cell: number,
  name: string,
  blurb: string,
  done: Deed,
) {
  return { id, cell, name, blurb, done };
}

// Judge the entry, not the live kill count. Beating half a double bill
// before dying earns Paste Maker but doesn't complete the shortcut.
function afterClear(test: (s: FuryState) => boolean): Deed {
  return (s, cleared) => (cleared || earnedStanding(s.checkpoint)) && test(s);
}

function machines(s: FuryState) {
  return new Set(s.perks.filter(isGadget)).size;
}

function unhurt(s: FuryState) {
  return s.tally.hurts === s.checkpoint.tally.hurts;
}

const FIRST_TOUR = REALMS.slice(0, CIRCUIT);

function swept(s: FuryState, tour: typeof REALMS) {
  return tour.every((realm) => s.feats.includes(gradeId(realm.id, 'S')));
}

/** Things worth bragging about. Nothing here makes the pony any stronger. */
export const FEATS = [
  feat('paste', 8, 'Paste Maker', 'Yeet a boss.', (s) => s.tally.bosses >= 1),
  feat(
    'flawless',
    0,
    'Disgusting',
    'Earn a rank S.',
    (s, cleared) => cleared && s.rank === 'S',
  ),
  feat(
    'untouched',
    0,
    'Untouchable',
    'Clear level 6 or later without taking a hit.',
    (s, cleared) => cleared && s.stop >= 5 && unhurt(s),
  ),
  feat(
    'hattrick',
    5,
    'Hat Trick',
    'Wear three hats at once.',
    (s) => hatsWorn(s.tally.style) >= 3,
  ),
  feat(
    'crown',
    5,
    'You Are The Horse Now',
    'Wear the crown.',
    (s) => hatsWorn(s.tally.style) >= MAX_HATS,
  ),
  feat(
    'fifty',
    2,
    'Fifty Not Out',
    'Reach a 50 combo.',
    (s) => s.tally.bestCombo >= 50,
  ),
  feat(
    'carpal',
    2,
    'Carpal Tunnel',
    'Reach a 150 combo.',
    (s) => s.tally.bestCombo >= 150,
  ),
  feat(
    'abattoir',
    7,
    'Abattoir',
    'A thousand bodies in one run.',
    (s) => s.tally.kills >= 1000,
  ),
  feat(
    'dancer',
    2,
    'Lord of the Dance',
    'Land 25 tricks in one run.',
    (s) => s.tally.tricks >= 25,
  ),
  feat(
    'saint',
    7,
    'Saint',
    'Spare ten VIPs in one run.',
    (s) => s.tally.spared >= 10,
  ),
  feat(
    'monster',
    7,
    'Monster',
    'Kick five VIPs in one run. You know what you did.',
    (s) => s.tally.monstered >= 5,
  ),
  feat(
    'hoarder',
    4,
    'Hoarder',
    'Hold twelve perks.',
    afterClear((s) => s.perks.length >= 12),
  ),
  feat(
    'machinist',
    6,
    'Fully Automated',
    'Carry five different machines.',
    afterClear((s) => machines(s) >= 5),
  ),
  feat(
    'charity',
    3,
    'Charity Case',
    'Clear a level after dying there twice.',
    (s, cleared) => cleared && s.checkpoint.tries >= 2,
  ),
  feat(
    'regular',
    3,
    'Glue Factory Regular',
    'Die 25 times in one run.',
    (s) => s.tally.deaths >= 25,
  ),
  feat(
    'taxed',
    8,
    'Tax Bracket',
    'Hold 200 coins.',
    (s) => s.tally.coins >= 200,
  ),
  feat(
    'certifiable',
    4,
    'Certifiable',
    'Clear a level with six kinds of madness.',
    (s, cleared) => cleared && s.muts.length >= 6,
  ),
  feat(
    'sunset',
    6,
    'Sunset',
    'Yeet the sun.',
    (s, cleared) => cleared && sunStop(s.route, s.stop),
  ),
  feat(
    'seconds',
    4,
    'Second Helping',
    'Reach level 13.',
    afterClear((s) => s.stop >= 12),
  ),
  feat('overtime', 6, 'Unpaid Overtime', 'Outlive three suns.', (s) =>
    overtime(s.route, s.stop),
  ),
  feat(
    'tourist',
    4,
    'Gift Shop',
    'Bring home all twelve first-tour souvenirs.',
    (s) => FIRST_TOUR.every(({ id }) => s.feats.includes(stampId(id))),
  ),
  feat(
    'dean',
    0,
    'Dean of Yeet',
    'Hold rank S in all twelve first-tour worlds.',
    (s) => swept(s, FIRST_TOUR),
  ),
  feat(
    'wake',
    4,
    'The Full Wake',
    'Collect a souvenir in all 24 worlds.',
    (s) => souvenirsIn(s.feats).length === REALMS.length,
  ),
  feat('honours', 0, 'Summa Cum Loud', 'Hold rank S in all 24 worlds.', (s) =>
    swept(s, REALMS),
  ),
  feat(
    'million',
    1,
    'Seven Figures',
    'Score a million points.',
    (s) => s.tally.score >= 1_000_000,
  ),
] as const;

/** One line on the rap sheet. */
export type Feat = (typeof FEATS)[number];

/** Key of one rap-sheet line. */
export type FeatId = Feat['id'];

/** The rap sheet entries behind a list of ids, in the sheet's own order. */
export function featsNamed(ids: readonly string[]) {
  return FEATS.filter((entry) => ids.includes(entry.id));
}

function record(s: FuryState, id: FeatId | StampId) {
  if (s.feats.includes(id)) return;
  s.feats.push(id);
  s.news.push(id);
}

/** Files the rank just earned in a world. The passport shows the best. */
function grade(s: FuryState, realm: RealmId) {
  if (!s.rank) return;
  const id = gradeId(realm, s.rank);
  if (!s.feats.includes(id)) s.feats.push(id);
}

/**
 * Adds whatever the run has just earned to its rap sheet. `cleared` is true
 * when a boss has just died, false when the pony has.
 */
export function awardFeats(s: FuryState, cleared: boolean) {
  if (cleared) {
    const realm = realmAt(s.route, s.stop).id;
    record(s, stampId(realm));
    grade(s, realm);
  }
  for (const entry of FEATS) if (entry.done(s, cleared)) record(s, entry.id);
}
