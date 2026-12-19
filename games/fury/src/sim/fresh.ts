import { gadgetsFor } from './gear/gadgets';
import { hireCrew, withCrew } from './gear/crew';
import { modsFor } from './gear/perks';
import type { PerkId } from './types/perk-ids';
import {
  overtime,
  pityCap,
  standardRoute,
  type RealmId,
} from './content/realms';
import { mutatorsAt } from './gear/mutators';
import { pickSuper } from './combat/supers';
import { HEARTS } from './tuning';
import type { Checkpoint, FuryState, Tally } from './types/types';

/** What a new run starts from. */
export interface FuryOptions {
  seed: number;
  route?: RealmId[];
  tutorial?: boolean;
  perks?: PerkId[];
  /** Restart from the top of a level instead of the first one. */
  resume?: Checkpoint | null;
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

/**
 * Extra hits the pony can take after dying on one level `tries` times, up to
 * the `cap` that level allows.
 */
export function pityFor(tries: number, cap = 3) {
  return Math.min(cap, Math.floor(tries / 2));
}

/**
 * Hits a pony with these perks can take, before any pity. It is one fewer
 * `late`, in overtime, though never fewer than two.
 */
export function sturdiness(perks: readonly PerkId[], late = false) {
  const hits = HEARTS + (perks.includes('udder') ? 1 : 0);
  return late ? Math.max(2, hits - 1) : hits;
}

/** Retry the current stop or bank the next one before the travel animation. */
export function checkpointOf(
  s: FuryState,
  leg: 'here' | 'next' = 'here',
): Checkpoint {
  const stop = leg === 'next' ? s.stop + 1 : s.stop;
  const perks = [...s.perks];
  if (leg === 'next') hireCrew(perks, stop);
  return {
    seed: s.seed,
    stop,
    tries: 0,
    perks,
    tally: { ...s.tally, combo: 0 },
  };
}

/** A run standing at the top of a level, before any music has been cued. */
export function blankFury(options: FuryOptions): FuryState {
  const from = options.resume ?? null;
  const stop = from?.stop ?? 0;
  const perks = withCrew(from?.perks ?? options.perks ?? [], stop);
  const tally = from ? { ...from.tally, combo: 0 } : zeroTally();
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
    meter: {
      meter: mods.headStart,
      rage: 0,
      until: 0,
      armed: false,
      weapon: pickSuper(stop, 0),
      used: 0,
      sweep: { side: 0, until: 0, chain: 0 },
      copy: false,
      copyAt: 0,
      stretch: 0,
    },
    perks,
    gadgets: gadgetsFor(perks),
    strikes: [],
    muts: mutatorsAt(options.seed, stop),
    checkpoint: {
      seed: options.seed,
      stop,
      tries,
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
