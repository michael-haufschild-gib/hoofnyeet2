import { CLIMATE } from '../../content/climate';
import { demolitionAt } from '../../sim/demolition';
import type { DemolitionTarget } from '../../sim/types/demolition';
import { CIRCUIT } from '../../sim/content/worlds';
import { isMidwayLevel } from '../scenery/midway/pages';
import type { RealmDef } from '../../sim/content/companies';
import { PARTS, type CAST_PAGES } from './directory';
import type { OutfitPage } from '../../content/outfit';
import { RIDERS_FROM } from '../../sim/chart/riders';
import { sideshowTicket } from '../../sim/chart/sideshows';
import type { EncoreId } from '../../sim/types/special';
import { venueAt, type Venue } from '../../sim/content/venues';
import type { BossActor } from '../../sim/content/bosses';
import { GUESTS } from '../../sim/gear/tourists';
import {
  realmArt,
  realmAt,
  bossAmmo,
  bossAt,
  plusOneAt,
  REALMS,
  type RealmId,
} from '../../sim/content/realms';
import type { ActorId } from '../../sim/content/roster';
import type { FuryState } from '../../sim/types/types';
import { actorPath, headlinerPath, sheetPath } from '../../posters';
import { railStrip, tracksideCast, tracksideFiles } from '../arena/supporters';

export { actorPath, headlinerPath, sheetPath } from '../../posters';

const PASSENGERS = ['bailiffs', 'probate', 'eggheads'] as const;

/** The bank sends the bailiffs first. The will and the heirs follow. */
export function riderPage(stop: number) {
  return PASSENGERS[Math.floor(stop / 12) % PASSENGERS.length] ?? PASSENGERS[0];
}

/** Grid pages of independently moving body parts. */
export type PartSheet =
  | OutfitPage
  | (typeof PASSENGERS)[number]
  | EncoreId
  | 'aftershock'
  | 'shitstorm'
  | 'bunker'
  | 'forelock'
  | 'tongues'
  | 'spares'
  | 'halftime'
  | 'overstuffed'
  | 'bonebroth'
  | 'millworks'
  | 'haywire'
  | 'veneers'
  | 'spacing'
  | 'workshop'
  | 'tribunal'
  | 'objection'
  | 'wrecks'
  | 'ringpull'
  | 'lastbell'
  | (typeof CAST_PAGES)[number][0];

/** The one sheet shared by every part of three four-piece characters. */
export function costumePath(sheet: PartSheet) {
  if (sheet === 'orbital') return '/arcade/cast/skyhook.webp';
  return '/arcade/cast/' + sheet + '.webp';
}

/** Promoted from the Reef cast to travel with the sky until the run closes. */
export const BANNER_PILOT = costumePath('bathroom');

const VIPS: readonly ActorId[] = ['rescue', 'smooch', 'stork'];

/** Characters that can turn up in any world. */
const EVERYWHERE: readonly ActorId[] = [
  'tnt',
  'piggy',
  ...VIPS,
  'piano',
  'sheep',
  'ghost',
  'skeleton',
  'reaper',
];

/** The waves and crowd stay local. The two billed bosses can come from elsewhere. */
function realmCast(
  realm: RealmDef,
  stop: number,
  localFarm: boolean,
  prizes: boolean,
  chase: boolean,
) {
  // Both procedural Farm waves and Rampage use grunts. Only the scripted chase adds a runner.
  const firstFarm = stop === 0 && realm.id === 'farm';
  const cast: ActorId[] = firstFarm
    ? [...realm.cast.grunt]
    : Object.values(realm.cast).flat();
  if (firstFarm && chase) cast.push('fireGoose');
  // Even the fourth boss escort is below the guestShare threshold.
  if (stop >= 4) cast.push(...GUESTS[realm.id]);
  if (!firstFarm || !localFarm) cast.push(realm.shot, ...EVERYWHERE);
  const company = new Set([...cast, ...tracksideCast(realm.id)]);
  if (!prizes) company.delete('piggy');
  return company;
}

// A boss can borrow the costume even when the portrait never appears.
// The first perk can add a piano. Starting gear and headliners book their own.
function needsPortrait(actor: ActorId, stop: number, level: number) {
  if (actor === 'piano') return stop > 0;
  // VIPs need a tier-five phrase or a returning venue's curtain act.
  return stop >= 3 || level > CIRCUIT || !VIPS.includes(actor);
}

function bring(
  paths: Set<string>,
  actor: ActorId,
  portrait = true,
  actors?: Set<ActorId>,
) {
  actors?.add(actor);
  if (portrait) paths.add(actorPath(actor));
  const row = PARTS.get(actor);
  if (row) paths.add(costumePath(row.page));
}

function headliner(
  paths: Set<string>,
  actor: BossActor,
  actors?: Set<ActorId>,
) {
  // The host's kit need not include its guest. Supers still swallow the portrait.
  bring(paths, actor, true, actors);
  paths.add(headlinerPath(actor));
  bring(paths, bossAmmo(actor), true, actors);
}

function residentAct(
  paths: Set<string>,
  { resident }: Venue,
  actors?: Set<ActorId>,
) {
  if (!resident) return;
  paths.add(costumePath('workshop'));
  bring(paths, resident.actor, true, actors);
  if (resident.partner) bring(paths, resident.partner, true, actors);
}

// A bank, either skill act or a sprung resident can throw a coin into the stands.
// Unseeded library and retention requests keep the union of every possible draw.
function prizeBill(stop: number, venue: Venue, seed?: number) {
  if (seed === undefined || stop < 2 || stop % 2 === 1) return true;
  return (
    venue.resident?.kind === 'spring' || sideshowTicket({ seed, stop }) !== null
  );
}

function bringGuests(paths: Set<string>, stop: number, prizes: boolean) {
  if (prizes && stop > 0) paths.add(costumePath('spares'));
  if (stop >= 2) paths.add(costumePath('halftime'));
  if (stop >= RIDERS_FROM) paths.add(costumePath(riderPage(stop)));
  if (prizes && stop >= 2 && stop % 2 === 0) {
    paths.add(sheetPath('skill-acts'));
    paths.add(costumePath('tongues'));
  }
  if (stop >= 5 && stop % 2 === 1) paths.add(sheetPath('flying-pigs'));
}

/** Handless dial repairs, eye springs and suspended gears. */
export const TOWER_PARTS = '/arcade/scenery/clockwork.webp';
/** Two tall banks and two low cloud trains, cut after keying. */
export const FARM_CLOUDS = '/arcade/scenery/clouds.webp';
/** Mounted animals, their poles and the organ's near rail. */
export const CAROUSEL_PARTS = '/arcade/scenery/carousel.webp';
/** Telephones, cords and the clerk's private entrance. */
export const MINISTRY_PARTS_PATH = '/arcade/scenery/ministry.webp';
/** The separate pupil, claws and eye socket first used on Jurassic Pork. */
export const EVIL_EYE = '/arcade/cast/evil-eye.webp';
/** The same rubber duck that keeps a career afloat joins the water slide. */
export const DUCK_FLOAT = '/arcade/gear/lifering.webp';

const MACHINES: Partial<Record<number, string>> = {
  2: costumePath('wrecks'),
  3: costumePath('wrecks'),
  4: costumePath('wrecks'),
  5: '/arcade/scenery/moon-parts.webp',
  6: costumePath('ringpull'),
  7: costumePath('ringpull'),
  8: '/arcade/scenery/feast-parts.webp',
  9: costumePath('lastbell'),
  10: costumePath('lastbell'),
  11: costumePath('ringpull'),
  12: costumePath('lastbell'),
  15: '/arcade/scenery/coffin-wheel.webp',
  16: costumePath('spacing'),
  27: '/arcade/scenery/egg-claw.webp',
};

/** Moving parts in this painting, including borrowed actors on a different overtime bill. */
export function stageParts(level: number) {
  if (isMidwayLevel(level)) return '/arcade/scenery/place-' + level + '.webp';
  if (level === 13) return actorPath('ghost');
  if (level === 25) return actorPath('bareEgg');
  if (level === 28) return actorPath('eggParcel');
  return MACHINES[level];
}

const AT_HORIZON = new Set([DUCK_FLOAT, ...Object.values(MACHINES)]);

/** Small foreground cuts are minified at the horizon. Keep the large paintings at one resolution. */
export function tinyScenery(path: string) {
  return path.startsWith('/arcade/scenery/place-') || AT_HORIZON.has(path);
}

function dressFactory(paths: Set<string>) {
  for (const page of ['paddock', 'workshop', 'orbital', 'millworks'] as const)
    paths.add(costumePath(page));
}

function scenery(paths: Set<string>, { id, level }: Venue) {
  if (level === CLIMATE.level) dressFactory(paths);
  const parts = stageParts(level);
  if (parts) paths.add(parts);
  if (id === 'flume') paths.add(realmArt('reef'));
  if (level > CIRCUIT) return;
  if (id === 'clock') paths.add(TOWER_PARTS);
  if (id === 'office') paths.add(MINISTRY_PARTS_PATH);
  if (id === 'carnival') paths.add(CAROUSEL_PARTS);
  if (id === 'afterlife') paths.add(DUCK_FLOAT);
  if (id === 'farm') {
    paths.add(costumePath('millworks'));
    paths.add(costumePath('haywire'));
    paths.add(costumePath('veneers'));
    paths.add(FARM_CLOUDS);
  }
}

/** The encore stops in a new venue, with the world’s original cast and trophy. */
export function venuePainting({ id, level }: Venue) {
  return level <= CIRCUIT
    ? realmArt(id)
    : '/arcade/places/place-' + level + '.webp';
}

/** First-tour sets borrow cast members. Returns carry all moving parts on the scenery itself. */
export function leavingPictures(route: readonly RealmId[], stop: number) {
  const venue = venueAt(route, stop);
  if (venue.level <= CIRCUIT) return stopArt(route, stop);
  const paths = new Set([venuePainting(venue)]);
  scenery(paths, venue);
  return paths;
}

/** Every target carries its intact face, bent shell, wreck and three moving parts. */
export function scrapSheet(target: DemolitionTarget) {
  return '/arcade/cast/scrap-' + target + '.webp';
}

/** Everything needed to dress this stop, including traveling acts. */
export function stopArt(
  route: readonly RealmId[],
  stop: number,
  group: 'opening' | 'all' | 'travel' = 'all',
  actors?: Set<ActorId>,
  seed?: number,
  tutorial?: FuryState['tutorial'],
) {
  const realm = realmAt(route, stop);
  const venue = venueAt(route, stop);
  const paths = new Set<string>();
  // An interrupted crossing also needs the departing sky on a cold load.
  const round = group === 'travel' ? demolitionAt(stop) : null;
  if (round) {
    paths.add(scrapSheet(round.target));
    paths.add(venuePainting(venueAt(route, stop - 1)));
  }
  if (stop >= 8) paths.add(EVIL_EYE);
  const host = bossAt(route, stop).actor;
  // The Combine needs only the opening cast and its own egg. A one-stop Sun borrows other costumes.
  const localFarm = group === 'opening' || host === 'baler';
  const prizes = prizeBill(stop, venue, seed);
  // Match openingChart for live runs. Library and retention calls keep both openings.
  const chase =
    tutorial === undefined ||
    (tutorial === true && route.length === REALMS.length);
  for (const actor of realmCast(realm, stop, localFarm, prizes, chase))
    bring(paths, actor, needsPortrait(actor, stop, venue.level), actors);
  for (const file of tracksideFiles(realm.id)) paths.add(file);
  paths.add(railStrip(realm.id).page);
  residentAct(paths, venue, actors);
  bringGuests(paths, stop, prizes);
  paths.add(venuePainting(venue));
  scenery(paths, venue);
  if (stop >= 4) paths.add('/arcade/stomp-' + realm.id + '.webp');
  headliner(paths, host, actors);
  const guest = plusOneAt(route, stop);
  if (guest) headliner(paths, guest.actor, actors);
  return paths;
}
