import type { ENCORE_ROUNDS } from './encores';
import type { PitchShape } from '../types/lob';
import type { ActorId } from './roster';

/** A boss can charge, swap perches, or throw one or two loaded props. */
type Move = 'charge' | 'cross' | 'pitch' | 'pair';

/**
 * The hand, mouth or nozzle where the live round leaves its puppeteer.
 * inset is measured from the perch toward the pony. Height is the distance
 * from the lane to the bottom of the projectile.
 */
interface Throw {
  inset: number;
  height: number;
  apex: number;
  skip: boolean;
  flight?: PitchShape;
}

/** What the headliner does after firing its loaded opening round. */
function act(
  inset: number,
  height: number,
  apex: number,
  skip: boolean,
  moves: readonly Move[],
) {
  return { muzzle: { inset, height, apex, skip }, moves };
}

type Profile = readonly [PitchShape, number];

interface Programme {
  muzzle: Throw;
  moves: readonly Move[];
  round?: keyof typeof ENCORE_ROUNDS;
  second?: Throw;
}

function barrel(inset: number, height: number, [flight, apex]: Profile): Throw {
  const skip =
    flight === 'ricochet' || flight === 'roll' || flight === 'plunge';
  return { inset, height, apex, skip, flight };
}

/** Both rounds leave the same hand. Force a charge after the opening volley. */
function encore(
  round: keyof typeof ENCORE_ROUNDS,
  inset: number,
  height: number,
  first: Profile,
  second: Profile | null,
  moves: readonly Move[],
): Programme {
  return {
    round,
    muzzle: barrel(inset, height, first),
    ...(second ? { second: barrel(inset, height, second) } : {}),
    moves: ['charge', ...moves],
  };
}

/** Stage directions travel with the actor, even when resurrected as a guest. */
export const BOSS_ACTS = {
  baler: act(42, 68, 63, true, [
    'charge',
    'charge',
    'cross',
    'charge',
    'pitch',
  ]),
  jaws: act(30, 108, 155, false, [
    'charge',
    'charge',
    'pitch',
    'charge',
    'cross',
  ]),
  piano: act(54, 74, 140, false, [
    'charge',
    'pair',
    'charge',
    'charge',
    'cross',
  ]),
  officeGoose: act(78, 44, 94, true, ['charge', 'cross', 'pitch', 'charge']),
  mothership: act(63, 23, 94, false, [
    'charge',
    'pitch',
    'charge',
    'cross',
    'pair',
  ]),
  reaper: act(58, 175, 65, false, [
    'charge',
    'pair',
    'charge',
    'cross',
    'charge',
  ]),
  lobster: act(81, 97, 98, true, ['charge', 'cross', 'charge', 'pair']),
  turkey: act(72, 158, 94, false, [
    'charge',
    'charge',
    'pitch',
    'cross',
    'charge',
  ]),
  boar: act(73, 92, 58, true, ['charge', 'pair', 'charge', 'cross']),
  diva: act(62, 177, 72, false, ['charge', 'cross', 'pair', 'charge', 'pitch']),
  appendix: act(26, 172, 54, true, [
    'charge',
    'pitch',
    'charge',
    'pair',
    'cross',
  ]),
  cuckoo: act(67, 62, 125, true, ['charge', 'cross', 'charge', 'pitch']),
  sun: act(48, 116, 124, false, [
    'charge',
    'pair',
    'charge',
    'cross',
    'pair',
    'charge',
  ]),
  organCart: encore('beatingHeart', 66, 130, ['roll', 38], null, [
    'pitch',
    'charge',
    'cross',
    'charge',
  ]),
  floss: encore('saintMolar', 75, 67, ['sling', 125], null, [
    'charge',
    'pitch',
    'charge',
    'cross',
  ]),
  popcorn: encore(
    'cornEye',
    79,
    97,
    ['glide', 136],
    ['ricochet', 66],
    ['cross', 'pair', 'charge', 'charge'],
  ),
  frostbite: encore('toeTeeth', 81, 59, ['ricochet', 98], null, [
    'charge',
    'pitch',
    'cross',
  ]),
  blender: encore(
    'yolkEye',
    82,
    133,
    ['glide', 122],
    ['roll', 28],
    ['pitch', 'charge', 'cross', 'pair'],
  ),
  toasterBoss: encore(
    'burntSoul',
    43,
    185,
    ['pop', 94],
    ['ricochet', 57],
    ['cross', 'charge', 'pair'],
  ),
  shitbeard: encore('chainPlug', 84, 25, ['roll', 20], null, [
    'pair',
    'charge',
    'cross',
    'charge',
  ]),
  maitre: encore('spareArm', 79, 174, ['sling', 102], null, [
    'pitch',
    'cross',
    'charge',
    'charge',
  ]),
  widow: encore('hotFossil', 78, 91, ['pop', 146], null, [
    'cross',
    'charge',
    'pair',
    'charge',
  ]),
  dove: encore(
    'glassTear',
    78,
    169,
    ['plunge', 38],
    ['sling', 145],
    ['pair', 'charge', 'cross', 'pitch'],
  ),
  rites: encore('waxSeal', 82, 121, ['glide', 93], null, [
    'cross',
    'charge',
    'charge',
    'pair',
  ]),
  blueSun: encore(
    'veiledEgg',
    84,
    92,
    ['pop', 155],
    ['ricochet', 88],
    ['cross', 'pair', 'charge', 'charge'],
  ),
  rent: encore('padlockEgg', 82, 172, ['plunge', 49], null, [
    'cross',
    'charge',
    'pitch',
    'charge',
    'pair',
  ]),
  sugar: encore('boiledOrb', 78, 98, ['ricochet', 122], null, [
    'charge',
    'pair',
    'charge',
    'cross',
    'charge',
  ]),
  claw: encore(
    'clawPod',
    81,
    33,
    ['roll', 35],
    ['pop', 170],
    ['pitch', 'cross', 'charge', 'pair'],
  ),
  postmaster: encore('stampEgg', 85, 143, ['plunge', 68], null, [
    'cross',
    'pitch',
    'charge',
    'charge',
  ]),
  ray: encore('lavaYolk', 65, 74, ['glide', 154], null, [
    'pair',
    'charge',
    'charge',
    'cross',
  ]),
  exorcyst: encore('cursedEgg', 84, 132, ['sling', 161], null, [
    'charge',
    'pitch',
    'cross',
    'pair',
  ]),
  codfish: encore(
    'codSoap',
    72,
    54,
    ['ricochet', 134],
    ['roll', 31],
    ['charge', 'cross', 'pair', 'charge'],
  ),
  chef: encore('friedSibling', 76, 104, ['pop', 182], null, [
    'pitch',
    'charge',
    'charge',
    'cross',
  ]),
  granny: encore('grannyTeeth', 74, 76, ['ricochet', 67], null, [
    'charge',
    'cross',
    'pair',
  ]),
  forceps: encore('brassBell', 77, 106, ['sling', 134], null, [
    'cross',
    'pair',
    'charge',
  ]),
  sphincter: encore('marbleEgg', 84, 25, ['roll', 29], null, [
    'pitch',
    'charge',
    'cross',
    'pair',
    'charge',
  ]),
  brenda: encore(
    'dawnEgg',
    83,
    97,
    ['sling', 180],
    ['roll', 42],
    ['charge', 'cross', 'pair', 'charge', 'pitch'],
  ),
};

/** A world headliner or the Sun itself. */
export type BossActor = keyof typeof BOSS_ACTS;

/**
 * The late finales are countered and cracked like the Sun, even on a
 * short tour whose last painting is not the cuckoo clock.
 */
export function isSolarBoss(actor: ActorId) {
  return actor === 'sun' || actor === 'blueSun' || actor === 'brenda';
}

/** True of an actor with an authored fight and at least one loaded shot. */
export function hasAct(actor: ActorId): actor is BossActor {
  return Object.hasOwn(BOSS_ACTS, actor);
}

/** The programme played by an attacker cast in the boss role. */
export function bossAct(actor: ActorId): Programme {
  if (hasAct(actor)) return BOSS_ACTS[actor];
  throw new Error('No boss act for ' + actor);
}
