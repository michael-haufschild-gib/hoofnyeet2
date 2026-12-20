import { gadgetsFor } from './gear/gadgets';
import { hireCrew, withCrew } from './gear/crew';
import { modsFor } from './gear/perks';
import type { CommandRest } from './types/footwork';
import type { PerkId } from './types/perk-ids';
import {
  overtime,
  pityCap,
  standardRoute,
  type RealmId,
} from './content/realms';
import { mutatorsAt } from './gear/mutators';
import { pickSuper } from './combat/supers';
import {
  pityFor,
  protectSpecial,
  retryCheckpoint,
  unspentKicks,
} from './types/career';
import { ORBITAL_STOP, specialCost } from './types/special';
import { HEARTS, STEP } from './tuning';
import type { Checkpoint, FuryState, Power, Tally } from './types/types';

/** What a new run starts from. */
export interface FuryOptions {
  seed: number;
  route?: RealmId[];
  tutorial?: boolean;
  perks?: PerkId[];
  /** Restart from the top of a level instead of the first one. */
  resume?: Checkpoint | null;
  /** Logged only for Again. Continue can start from the same checkpoint. */
  retry?: 'death';
  /** The rap sheet so far, so nothing is awarded twice. */
  feats?: readonly string[];
}

function zeroTally(): Tally {
  return {
    score: 0,
    combo: 0,
    bestCombo: 0,
    kills: 0,
    perfects: 0,
    hits: 0,
    whiffs: 0,
    coins: 0,
    bosses: 0,
    spared: 0,
    monstered: 0,
    deaths: 0,
    hurts: 0,
    tricks: 0,
    style: 0,
  };
}

export { pityFor };

/**
 * Hits a pony with these perks can take, before any pity. It is one fewer
 * `late`, in overtime, though never fewer than two.
 */
export function sturdiness(perks: readonly PerkId[], late = false) {
  const hits = HEARTS + (perks.includes('udder') ? 1 : 0);
  return late ? Math.max(2, hits - 1) : hits;
}

/** Keep even a partly earned move. The first fresh charge at the twentieth stop is the laser. */
export function bookOrbital(tally: Tally, stop: number) {
  if (stop < ORBITAL_STOP || tally.orbitalAt !== undefined) return;
  const held = unspentKicks(tally) > 0;
  if (!held) delete tally.drawnSpecial;
  tally.orbitalAt = (tally.lastSpecial?.uses ?? 0) + (held ? 1 : 0);
}

function entryTally(stop: number, previous?: Tally) {
  const tally = previous ? { ...previous, combo: 0 } : zeroTally();
  bookOrbital(tally, stop);
  return tally;
}

// Omit an empty meter so checkpoints without a bank still compare equal across tabs.
function rageBank(rage = 0) {
  return rage > 0 ? { rage } : {};
}

// Live combat decrements these records in place. Never lend it the entry receipt.
function commandBank(resting?: CommandRest[]) {
  return resting?.length
    ? { resting: resting.map((move) => ({ ...move })) }
    : {};
}

// Head Start already guarantees the floor, including when selected on this trip.
function autoBank(s: FuryState) {
  const { armed, meter, weapon, copy } = s.meter;
  if (armed) return { auto: { weapon, copy } };
  return meter > s.mods.headStart ? { auto: meter } : {};
}

/** Retry the current stop or bank the next one before the travel animation. */
export function checkpointOf(
  s: FuryState,
  leg: 'here' | 'next' = 'here',
): Checkpoint {
  const stop = leg === 'next' ? s.stop + 1 : s.stop;
  const perks = [...s.perks];
  if (leg === 'next') hireCrew(perks, stop);
  const tally = entryTally(stop, s.tally);
  if (leg === 'next') protectSpecial(tally, specialCost(s.stop), stop);
  return {
    seed: s.seed,
    stop,
    tries: 0,
    ...rageBank(s.meter.rage),
    ...autoBank(s),
    ...commandBank(s.meter.resting),
    perks,
    tally,
  };
}

/** Install the next stop's crew, reserve its first new special and bank the starting conditions. */
export function advanceFuryStop(s: FuryState) {
  protectSpecial(s.tally, specialCost(s.stop), s.stop + 1);
  s.stop += 1;
  bookOrbital(s.tally, s.stop);
  hireCrew(s.perks, s.stop);
  // A longer shopping trip must not buy the crew an earlier first shot.
  s.gadgets = gadgetsFor(s.perks);
  for (const gadget of s.gadgets)
    gadget.next = (s.step + Math.round(gadget.next / STEP)) * STEP;
  delete s.crewAt;
  s.pony.beansAt = 0;
  s.wave = 0;
  delete s.judgedFrom;
  s.news = [];
  s.pony.blackholeUsed = false;
  delete s.pony.scuffedUntil;
  delete s.pony.claimTick;
  delete s.pony.connectedTick;
  s.pony.defib = s.mods.defib && !overtime(s.route, s.stop);
  s.pony.maxHearts = sturdiness(s.perks, overtime(s.route, s.stop));
  s.pony.hearts = s.pony.maxHearts;
  s.meter.used = 0;
  delete s.meter.scored;
  s.muts = mutatorsAt(s.seed, s.stop);
  if (!s.meter.armed) {
    s.meter.weapon = pickSuper(s.stop, 0);
    s.meter.meter = Math.max(s.meter.meter, s.mods.headStart);
  }
  s.checkpoint = checkpointOf(s);
  s.levelStep = s.step;
}

function openingPower(
  stop: number,
  floor: number,
  from?: Checkpoint | null,
): Power {
  const bank = from?.auto;
  const loaded = typeof bank === 'object' ? bank : undefined;
  const charge = typeof bank === 'number' ? Math.max(floor, bank) : floor;
  return {
    meter: loaded ? 1 : charge,
    rage: from?.rage ?? 0,
    ...commandBank(from?.resting),
    until: 0,
    armed: loaded !== undefined,
    weapon: loaded?.weapon ?? pickSuper(stop, 0),
    used: 0,
    sweep: { side: 0, until: 0, chain: 0 },
    copy: loaded?.copy ?? false,
    copyAt: 0,
    stretch: 0,
  };
}

/** A run standing at the top of a level, before any music has been cued. */
export function blankFury(options: FuryOptions): FuryState {
  const from = options.resume ? retryCheckpoint(options.resume) : null;
  const stop = from?.stop ?? 0;
  const perks = withCrew(from?.perks ?? options.perks ?? [], stop);
  const tally = entryTally(stop, from?.tally);
  const mods = modsFor(perks);
  const tries = from?.tries ?? 0;
  const route = options.route ?? standardRoute();
  const late = overtime(route, stop);
  const pity = pityFor(tries, pityCap(route, stop));
  const hearts = sturdiness(perks, late) + pity;
  return {
    seed: options.seed,
    step: 0,
    levelStep: 0,
    time: 0,
    phase: 'intro',
    since: 0,
    route,
    stop,
    wave: 0,
    grid: { beat: 1, zero: 0 },
    chart: [],
    enemies: [],
    missiles: [],
    pony: {
      hearts,
      maxHearts: hearts,
      mendAt: 0,
      aim: -1,
      aimedAt: -9,
      locks: { [-1]: 0, 1: 0 },
      whiffs: 0,
      invuln: 0,
      queued: { [-1]: null, 1: null },
      excused: { [-1]: 0, 1: 0 },
      lastKick: { at: -9, side: -1, grade: 'whiff', y: 0 },
      helmet: mods.helmet && !late,
      defib: mods.defib && !late,
      beansAt: 0,
      blackholeUsed: false,
    },
    tally,
    meter: openingPower(stop, mods.headStart, from),
    perks,
    gadgets: gadgetsFor(perks),
    strikes: [],
    muts: mutatorsAt(options.seed, stop),
    checkpoint: {
      seed: options.seed,
      stop,
      tries,
      ...rageBank(from?.rage),
      ...commandBank(from?.resting),
      ...(from?.auto ? { auto: from.auto } : {}),
      perks: [...perks],
      tally: { ...tally },
    },
    tape: [],
    killer: null,
    offer: [],
    feats: [...(options.feats ?? [])],
    news: [],
    rank: null,
    rerolls: 0,
    mods,
    events: [],
    uid: 0,
    inbox: [],
    tutorial: options.tutorial ?? false,
  };
}
