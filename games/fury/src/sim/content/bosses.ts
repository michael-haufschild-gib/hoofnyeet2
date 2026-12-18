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
};

/** A world headliner or the Sun itself. */
export type BossActor = keyof typeof BOSS_ACTS;

function hasAct(actor: ActorId): actor is BossActor {
  return Object.hasOwn(BOSS_ACTS, actor);
}

/** The programme played by an attacker cast in the boss role. */
export function bossAct(actor: ActorId): {
  muzzle: Throw;
  moves: readonly Move[];
} {
  if (hasAct(actor)) return BOSS_ACTS[actor];
  throw new Error('No boss act for ' + actor);
}
