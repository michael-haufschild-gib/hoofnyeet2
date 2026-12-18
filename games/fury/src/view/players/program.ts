import { PARTS, type CAST_PAGES } from './directory';
import { venueAt } from '../../sim/content/venues';
import { GUESTS } from '../../sim/gear/tourists';
import {
  realmArt,
  realmAt,
  bossAmmo,
  plusOneAt,
  type RealmDef,
  type RealmId,
} from '../../sim/content/realms';
import { actorDef, type ActorId, type SheetId } from '../../sim/content/roster';
import { tracksideCast } from '../arena/supporters';

/** Grid pages of independently moving body parts. */
export type PartSheet =
  | 'tongues'
  | 'spares'
  | 'workshop'
  | (typeof CAST_PAGES)[number][0];

/** The one sheet shared by every part of three four-piece characters. */
export function costumePath(sheet: PartSheet) {
  return '/arcade/cast/' + sheet + '.webp';
}

/** Characters that can turn up in any world. */
const EVERYWHERE: readonly ActorId[] = [
  'tnt',
  'piggy',
  'rescue',
  'smooch',
  'stork',
  'piano',
  'sheep',
  'ghost',
  'skeleton',
  'reaper',
];

/** The grid used for a cast member and the other acts on its page. */
export function sheetPath(sheet: SheetId) {
  return '/arcade/' + sheet + '.webp';
}

/** Portrait or sheet of a single actor. */
export function actorPath(actor: ActorId) {
  const art = actorDef(actor).art;
  return 'file' in art ? art.file : sheetPath(art.sheet);
}

/** Everyone a world can put on screen, its boss and its projectiles included. */
function realmCast(realm: RealmDef): ActorId[] {
  const cast = [...Object.values(realm.cast).flat(), ...GUESTS[realm.id]];
  const trackside = tracksideCast(realm.id);
  return [
    ...new Set([...cast, realm.shot, realm.boss, ...EVERYWHERE, ...trackside]),
  ];
}

function bring(paths: Set<string>, actor: ActorId) {
  paths.add(actorPath(actor));
  const row = PARTS.get(actor);
  if (row) paths.add(costumePath(row.page));
}

/** Everything needed to dress this stop, including traveling acts. */
export function stopArt(route: readonly RealmId[], stop: number) {
  const realm = realmAt(route, stop);
  const paths = new Set<string>();
  for (const actor of realmCast(realm)) bring(paths, actor);
  const { resident } = venueAt(route, stop);
  if (resident) {
    paths.add(costumePath('workshop'));
    bring(paths, resident.actor);
    if (resident.partner) bring(paths, resident.partner);
  }
  if (stop > 0) paths.add(costumePath('spares'));
  if (stop >= 2 && stop % 2 === 0) {
    paths.add(sheetPath('skill-acts'));
    paths.add(costumePath('tongues'));
  }
  if (stop >= 5 && stop % 2 === 1) paths.add(sheetPath('flying-pigs'));
  paths.add(realmArt(realm.id));
  paths.add('/arcade/stomp-' + realm.id + '.webp');
  const guest = plusOneAt(route, stop);
  if (guest) {
    bring(paths, guest.actor);
    bring(paths, bossAmmo(guest.actor));
  }
  return paths;
}
