import { HOME_CASTS, WAKE_CASTS, type RealmDef } from './companies';
import { venueAt } from './venues';
import {
  worldById,
  CIRCUIT,
  DISTRICTS,
  circuitLength,
  districtOf,
  type WorldId,
} from './worlds';
import { bossAct } from './bosses';
import { actorDef, type ActorId } from './roster';

/** Key of one world. Shared with the classic game's course table. */
export type RealmId = WorldId;

/** Waves fought in a world before its boss arrives. */
export const WAVES = 2;

/** The world at a route position; the route wraps for later laps. */
export function realmAt(route: readonly RealmId[], stop: number): RealmDef {
  const { id } = venueAt(route, stop);
  const realm = REALMS.find((row) => row.id === id);
  if (!realm) throw new Error('Missing company for ' + id);
  return realm;
}

/** Display name of a world. */
export function realmName(id: RealmId) {
  return worldById(id).name;
}

/** Display name of a world's boss. */
export function bossName(id: RealmId) {
  return worldById(id).boss;
}

/** True at the last stop of a lap, where the sun comes down to fight. */
export function sunStop(route: readonly RealmId[], stop: number) {
  const span = circuitLength(route);
  return stop % span === span - 1;
}

function billed<A extends RealmDef['boss'] | 'brenda'>(actor: A) {
  return { actor, name: actorDef(actor).name.replace(/^the /, 'The ') };
}

/** The clock's late acts stand in for the Sun at any lap's final venue. */
const REVIVALS = {
  farm: [billed('organCart'), billed('rent')],
  candy: [billed('floss'), billed('sugar')],
  carnival: [billed('popcorn'), billed('claw')],
  office: [billed('frostbite'), billed('postmaster')],
  moon: [billed('blender'), billed('ray')],
  afterlife: [billed('toasterBoss'), billed('exorcyst')],
  reef: [billed('shitbeard'), billed('codfish')],
  feast: [billed('maitre'), billed('chef')],
  jurassic: [billed('widow'), billed('granny')],
  opera: [billed('dove'), billed('forceps')],
  gut: [billed('rites'), billed('sphincter')],
  clock: [billed('blueSun'), billed('brenda')],
} as const;

/** Worlds in the order a run visits them. */
export const REALMS: readonly RealmDef[] = [
  ...HOME_CASTS,
  ...HOME_CASTS.map(
    (home): RealmDef => ({
      ...home,
      id: DISTRICTS[home.id],
      boss: REVIVALS[home.id][0].actor,
      cast: { ...home.cast, grunt: WAKE_CASTS[home.id] },
    }),
  ),
];

function headliner(route: readonly RealmId[], stop: number, finale: boolean) {
  const { id, level } = venueAt(route, stop);
  const district = districtOf(id);
  if (level > CIRCUIT && (finale || district !== 'clock')) {
    const acts = REVIVALS[finale ? 'clock' : district];
    return acts[level <= 2 * CIRCUIT ? 0 : 1];
  }
  if (finale) return { actor: 'sun' as const, name: 'The Sun' };
  const realm = realmAt(route, stop);
  if (id === 'noon')
    return { actor: 'cuckoo' as const, name: bossName('clock') };
  return { actor: realm.boss, name: bossName(realm.id) };
}

/** Who the boss at a stop is: the world's own, or the current lap's Sun. */
export function bossAt(route: readonly RealmId[], stop: number) {
  return headliner(route, stop, sunStop(route, stop));
}

const SHARE = { solo: 1, host: 0.55, guest: 0.45 };

/** Billing determines armour and whether to stagger the opening shot. */
export type BossRole = keyof typeof SHARE;

/** Each partner keeps its own rounded share, including the Auditor discount. */
export function bossArmour(
  route: readonly RealmId[],
  stop: number,
  discount: number,
  role: BossRole,
) {
  const finale = sunStop(route, stop) ? 6 : 0;
  const base = Math.min(12, 6 + stop) + Math.floor(stop / CIRCUIT) * 4 + finale;
  const bill = Math.max(3, Math.round(base * discount));
  const hp = Math.ceil(bill * SHARE[role]);
  // The opening tour already doubles base health. Add three more copies
  // over the remaining levels to 100, without restarting at a new venue.
  const span = 100 - CIRCUIT;
  const climbed = Math.min(span, Math.max(0, stop + 1 - CIRCUIT));
  return hp + Math.round((3 * hp * climbed) / span);
}

/** A returning guest brings its own ammunition, wherever it fights. */
export function bossAmmo(actor: ActorId): ActorId {
  if (actor === 'sun') return actor;
  const round = bossAct(actor).round;
  if (round) return round;
  const home = REALMS.find((r) => r.boss === actor);
  if (!home) throw new Error('No home for ' + actor);
  return home.shot;
}

/** Stop from which a boss brings the boss of the world before as its guest. */
const PLUS_ONE_FROM = 8;

/**
 * The boss that comes back from the dead to help at a stop, if any: from the
 * ninth level it is the one yeeted a world ago. The sun fights alone.
 */
export function plusOneAt(route: readonly RealmId[], stop: number) {
  if (stop < PLUS_ONE_FROM || sunStop(route, stop)) return null;
  const last = realmAt(route, stop - 1);
  if (last.id === realmAt(route, stop).id) return null;
  const guest = headliner(route, stop - 1, false);
  const name = 'The Late ' + guest.name.replace(/^The /, '');
  return { actor: guest.actor, name };
}

/** Laps of the tour a run gets before overtime. */
const OVERTIME_LAPS = 3;

/**
 * True once three suns are down. From there nothing heals or saves the pony,
 * pity runs out and everything keeps getting faster: the run can only end.
 */
export function overtime(route: readonly RealmId[], stop: number) {
  return stop >= circuitLength(route) * OVERTIME_LAPS;
}

/** Retry help tapers as the tour enters overtime and ends after its first extra lap. */
export function pityCap(route: readonly RealmId[], stop: number) {
  if (!overtime(route, stop)) return 3;
  const length = circuitLength(route);
  const extra = stop - length * OVERTIME_LAPS;
  // Losing healing, defibs and a heart together makes levels 37–39 unusually punishing.
  if (length === CIRCUIT && extra < 3) return 2;
  return extra < length ? 1 : 0;
}

/** Backdrop painting of a world. */
export function realmArt(id: RealmId) {
  return worldById(id).art;
}

/** The standard tour, farm first. */
export function standardRoute(): RealmId[] {
  return REALMS.map((realm) => realm.id);
}
