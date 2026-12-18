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
export type PartSheet = 'tongues' | 'spares' | 'workshop';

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

/** Everything needed to dress this stop, including traveling acts. */
export function stopArt(route: readonly RealmId[], stop: number) {
  const realm = realmAt(route, stop);
  const paths = new Set(realmCast(realm).map(actorPath));
  const { resident } = venueAt(route, stop);
  if (resident) {
    paths.add(costumePath('workshop'));
    paths.add(actorPath(resident.actor));
    if (resident.partner) paths.add(actorPath(resident.partner));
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
    paths.add(actorPath(guest.actor));
    paths.add(actorPath(bossAmmo(guest.actor)));
  }
  return paths;
}
