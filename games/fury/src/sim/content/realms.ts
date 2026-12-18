import { venueAt } from './venues';
import { worldById, type WorldId } from './worlds';
import { bossAct, type BossActor } from './bosses';
import type { TrackId } from '../chart/music';
import { actorDef, type ActorId } from './roster';

/** Key of one world. Shared with the classic game's course table. */
export type RealmId = WorldId;

/** Casting slots the wave composer fills from a world's company. */
export type CastRole =
  | 'grunt'
  | 'runner'
  | 'tank'
  | 'flyer'
  | 'dodger'
  | 'thrower';

/** One world: its company, what its throwers throw, and its boss. */
export interface RealmDef {
  id: RealmId;
  cast: Record<CastRole, readonly ActorId[]>;
  shot: ActorId;
  boss: Exclude<BossActor, 'sun' | 'blueSun' | 'brenda'>;
  music: TrackId;
  /** Playback rate of the track, which also scales its tempo. */
  rate: number;
  /** Fraction of the backdrop's height where hooves meet the ground. */
  floor: number;
}

/** Worlds in the order a run visits them. */
export const REALMS: readonly RealmDef[] = [
  {
    id: 'farm',
    cast: {
      grunt: ['sheep', 'palePig', 'hindMan', 'foreMan', 'wiener', 'panicWool'],
      runner: ['fireGoose', 'goose', 'costume'],
      tank: ['flexPig', 'fireWagon'],
      flyer: ['eggatha', 'porkchop'],
      dodger: ['buck', 'groom'],
      thrower: ['rooster'],
    },
    shot: 'panicEgg',
    boss: 'baler',
    music: 'farm',
    rate: 1,
    floor: 0.8,
  },
  {
    id: 'candy',
    cast: {
      grunt: ['frosty', 'pickle', 'sourTrio', 'pudding', 'toast', 'butter'],
      runner: ['ketchupQueen', 'frankfurter'],
      tank: ['donut', 'toaster'],
      flyer: ['hotcakes', 'dentures'],
      dodger: ['cranberry', 'omelette'],
      thrower: ['octoChef'],
    },
    shot: 'cake',
    boss: 'jaws',
    music: 'candy',
    rate: 1,
    floor: 0.82,
  },
  {
    id: 'carnival',
    cast: {
      grunt: ['pieClown', 'exposed', 'ballerina', 'topHat', 'aquaPenguin'],
      runner: ['banshee', 'auteur'],
      tank: ['sneezer', 'tuba'],
      flyer: ['flaps', 'bumble'],
      dodger: ['beachBall', 'dachshund'],
      thrower: ['magicRabbit'],
    },
    shot: 'tomato',
    boss: 'piano',
    music: 'carnival',
    rate: 1,
    floor: 0.8,
  },
  {
    id: 'office',
    cast: {
      grunt: ['stamp', 'judgeEgg', 'officer', 'tailor', 'printer', 'alarmed'],
      runner: ['undertaker', 'tennisDoc'],
      tank: ['cabinet', 'copier'],
      flyer: ['honcho', 'airliner'],
      dodger: ['overEasy', 'hamper'],
      thrower: ['portraitist'],
    },
    shot: 'stamp',
    boss: 'officeGoose',
    music: 'office',
    rate: 1.1,
    floor: 0.84,
  },
  {
    id: 'moon',
    cast: {
      grunt: ['slug', 'pilot', 'saturn', 'milkBlob', 'wedge', 'cheddar'],
      runner: ['astroCow', 'mutation'],
      tank: ['moonique', 'brainJar'],
      flyer: ['vacant', 'beef'],
      dodger: ['bloomers', 'glitterBall'],
      thrower: ['ufo'],
    },
    shot: 'wedge',
    boss: 'mothership',
    music: 'moon',
    rate: 1.08,
    floor: 0.84,
  },
  {
    id: 'afterlife',
    cast: {
      grunt: ['skeleton', 'casket', 'cleanBones', 'bones', 'breaker', 'horns'],
      runner: ['ghost', 'undertaker'],
      tank: ['bling', 'organist'],
      flyer: ['quack', 'heartPilot'],
      dodger: ['pantaloons', 'groom'],
      thrower: ['bride'],
    },
    shot: 'bouquet',
    boss: 'reaper',
    music: 'afterlife',
    rate: 1.15,
    floor: 0.86,
  },
  {
    id: 'reef',
    cast: {
      grunt: ['siren', 'plunger', 'stopper', 'pearl', 'sudsy', 'soap'],
      runner: ['walrus', 'prawn'],
      tank: ['whale', 'bathtub'],
      flyer: ['pelican', 'dentures'],
      dodger: ['beachBall', 'soap'],
      thrower: ['octoChef'],
    },
    shot: 'stopper',
    boss: 'lobster',
    music: 'afterlife',
    rate: 1.2,
    floor: 0.84,
  },
  {
    id: 'feast',
    cast: {
      grunt: ['toast', 'breakfastPan', 'butter', 'gravy', 'banquetFork'],
      runner: ['frankfurter', 'rooster'],
      tank: ['cloche', 'grinder', 'platter'],
      flyer: ['hotcakes', 'beef'],
      dodger: ['cranberry', 'pudding'],
      thrower: ['ketchupQueen'],
    },
    shot: 'tomato',
    boss: 'turkey',
    music: 'farm',
    rate: 1.06,
    floor: 0.84,
  },
  {
    id: 'jurassic',
    cast: {
      grunt: ['hamlet', 'truffle', 'cardShark', 'plucked', 'intestines'],
      runner: ['flamingo', 'peacock'],
      tank: ['volcano', 'propeller'],
      flyer: ['pelican', 'bumble'],
      dodger: ['eggling', 'fossil'],
      thrower: ['cheddar'],
    },
    shot: 'fossil',
    boss: 'boar',
    music: 'office',
    rate: 1.16,
    floor: 0.84,
  },
  {
    id: 'opera',
    cast: {
      grunt: ['bass', 'lungs', 'kidney', 'noodles', 'rose', 'vibrato'],
      runner: ['ballerina', 'banshee'],
      tank: ['tuba', 'grand'],
      flyer: ['chandelier', 'mask'],
      dodger: ['bell', 'topHat'],
      thrower: ['magicRabbit'],
    },
    shot: 'bell',
    boss: 'diva',
    music: 'carnival',
    rate: 1.05,
    floor: 0.86,
  },
  {
    id: 'gut',
    cast: {
      grunt: ['germ', 'friar', 'captain', 'queasy', 'screaming', 'parasol'],
      runner: ['strayEye', 'aceLiver'],
      tank: ['countKidney', 'gob'],
      flyer: ['nurse', 'glutton'],
      dodger: ['pill', 'platelet'],
      thrower: ['tapeworm'],
    },
    shot: 'molar',
    boss: 'appendix',
    music: 'moon',
    rate: 1.14,
    floor: 0.84,
  },
  {
    id: 'clock',
    cast: {
      grunt: ['alarm', 'pendulum', 'guinea', 'dentist', 'poodle', 'hoover'],
      runner: ['mutation', 'flatIron'],
      tank: ['nest', 'timeMachine', 'washer'],
      flyer: ['snooze', 'airliner'],
      dodger: ['cog', 'alarm'],
      thrower: ['guinea'],
    },
    shot: 'cog',
    boss: 'cuckoo',
    music: 'candy',
    rate: 1.04,
    floor: 0.84,
  },
];

/** Waves fought in a world before its boss arrives. */
export const WAVES = 2;

/** The world at a route position; the route wraps for later laps. */
export function realmAt(route: readonly RealmId[], stop: number): RealmDef {
  const id = route[stop % route.length] ?? 'farm';
  return REALMS.find((realm) => realm.id === id) ?? realmAt(['farm'], 0);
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
  return stop % route.length === route.length - 1;
}

function billed(actor: BossActor) {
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

function headliner(route: readonly RealmId[], stop: number, finale: boolean) {
  const { id, level } = venueAt(route, stop);
  if (level > REALMS.length && (finale || id !== 'clock')) {
    const acts = REVIVALS[finale ? 'clock' : id];
    return acts[level <= 2 * REALMS.length ? 0 : 1];
  }
  if (finale) return { actor: 'sun' as const, name: 'The Sun' };
  const realm = realmAt(route, stop);
  return { actor: realm.boss, name: bossName(realm.id) };
}

/** Who the boss at a stop is: the world's own, or the current lap's Sun. */
export function bossAt(route: readonly RealmId[], stop: number) {
  return headliner(route, stop, sunStop(route, stop));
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
  return stop >= route.length * OVERTIME_LAPS;
}

/**
 * Most pity a level has to give: three hits, one for the first lap of
 * overtime, and after that none at all.
 */
export function pityCap(route: readonly RealmId[], stop: number) {
  if (!overtime(route, stop)) return 3;
  return stop < route.length * (OVERTIME_LAPS + 1) ? 1 : 0;
}

/** Backdrop painting of a world. */
export function realmArt(id: RealmId) {
  return worldById(id).art;
}

/** The standard tour, farm first. */
export function standardRoute(): RealmId[] {
  return REALMS.map((realm) => realm.id);
}
