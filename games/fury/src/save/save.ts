import { readFuryClock } from './clock';
import { readFuryArrival } from './arrival';
import { readCommandRests } from './commands';
import { readDemolitionTimes, type DemolitionTime } from './demolition';
import type { SaveSchema } from '../../../../packages/core/src/index';
import { CLUCK_AT, OLD_BILL, ORBITAL_STOP } from '../sim/types/special';
import { SUPERS } from '../sim/types/auto';
import { canTakePerk, PERK_IDS, type PerkId } from '../sim/types/perk-ids';
import { printedSpecial, restoreUnprintedSpecial } from './printed';
import { readFuryTally, savedCount, OLD_KICKS, FLAT_SPECIAL } from './tally';
import {
  clearArrival,
  protectSpecial,
  retryCheckpoint,
} from '../sim/types/career';
import type { Checkpoint, Tally } from '../sim/types/types';

/** Where the brawl keeps its progress, separate from the classic game's save. */
export const FURY_SAVE_KEY = 'hoof-and-yeet:fury:v1';

/** Everything the brawl remembers between runs. */
export interface FurySave {
  best: number;
  bestCombo: number;
  /** Most worlds cleared in one run. */
  bestWorlds: number;
  coins: number;
  runs: number;
  kills: number;
  tutorialDone: boolean;
  music: boolean;
  effects: boolean;
  /** Best score per calendar day of the daily run, newest last. */
  daily: { day: string; score: number } | null;
  /** The level the endless run has reached, to carry on from. */
  run: Checkpoint | null;
  /** Ids of everything on the rap sheet. */
  feats: string[];
  /** Fastest finish per prop, rebuild and comparable rules. */
  demolition?: readonly DemolitionTime[];
}

/** A first-time player's save. */
export function defaultFurySave(): FurySave {
  return {
    best: 0,
    bestCombo: 0,
    bestWorlds: 0,
    coins: 0,
    runs: 0,
    kills: 0,
    tutorialDone: false,
    music: true,
    effects: true,
    daily: null,
    run: null,
    feats: [],
  };
}

function flag(source: object, key: string, fallback: boolean) {
  const value: unknown = Reflect.get(source, key);
  return typeof value === 'boolean' ? value : fallback;
}

function dailyOf(source: object): FurySave['daily'] {
  const value: unknown = Reflect.get(source, 'daily');
  if (typeof value !== 'object' || value === null) return null;
  const day: unknown = Reflect.get(value, 'day');
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return { day, score: savedCount(value, 'score', 0) };
}

function completedBills(uses: number) {
  return Math.max(0, Math.floor((uses - CLUCK_AT) / OLD_BILL));
}

const HALF_TEETH = 10;

function perksOf(value: unknown): PerkId[] {
  if (!Array.isArray(value)) return [];
  const held: PerkId[] = [];
  for (const item of value) {
    const perk = PERK_IDS.find((id) => id === item);
    if (perk && canTakePerk(held, perk)) held.push(perk);
  }
  return held;
}

function featsOf(source: object) {
  const value: unknown = Reflect.get(source, 'feats');
  if (!Array.isArray(value)) return [];
  const ids = value.filter((entry) => typeof entry === 'string');
  // Each of 24 destinations can retain four separate grades and a stamp.
  return [...new Set(ids)].slice(0, 180);
}

function bankedRage(value: object, stop: number, tally: Tally) {
  const rage: unknown = Reflect.get(value, 'rage');
  if (rage === 1 && stop > 0 && tally.bosses > 0 && tally.hits > 0)
    return { rage };
  return typeof rage === 'number' && rage > 0 && rage < 1 ? { rage } : {};
}

// Only weapons unlocked before this level can arrive already loaded.
function bankedAuto(value: object, stop: number, perks: readonly PerkId[]) {
  const auto: unknown = Reflect.get(value, 'auto');
  if (typeof auto === 'number' && stop > 0 && auto > 0 && auto < 1)
    return { auto };
  if (typeof auto !== 'object' || auto === null) return {};
  const id: unknown = Reflect.get(auto, 'weapon');
  const copy: unknown = Reflect.get(auto, 'copy');
  if (typeof copy !== 'boolean' || (copy && !perks.includes('carbon')))
    return {};
  const weapon = SUPERS.find((entry, index) => index < stop && entry.id === id);
  return weapon ? { auto: { weapon: weapon.id, copy } } : {};
}

function runOf(source: object, oldRampage: boolean): Checkpoint | null {
  const value: unknown = Reflect.get(source, 'run');
  if (typeof value !== 'object' || value === null) return null;
  const tally: unknown = Reflect.get(value, 'tally');
  if (typeof tally !== 'object' || tally === null) return null;
  const stop = savedCount(value, 'stop', 0);
  const perks = perksOf(Reflect.get(value, 'perks'));
  const totals = readFuryTally(tally, stop);
  const run: Checkpoint = {
    seed: savedCount(value, 'seed', 1),
    stop,
    tries: savedCount(value, 'tries', 0),
    ...bankedRage(value, stop, totals),
    ...readCommandRests(value),
    ...(totals.bosses > 0 ? bankedAuto(value, stop, perks) : {}),
    perks,
    tally: totals,
  };
  readFuryClock(run, value);
  readFuryArrival(run, value, tally, oldRampage);
  return run;
}

/** Rebuilds a save from untrusted JSON, keeping only fields that validate. */
export function parseFurySave(text: string | null): FurySave {
  const base = defaultFurySave();
  if (!text) return base;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return base;
  }
  return restore(parsed, false);
}

function restore(parsed: unknown, oldRampage: boolean): FurySave {
  if (typeof parsed !== 'object' || parsed === null) return defaultFurySave();
  return {
    best: savedCount(parsed, 'best', 0),
    bestCombo: savedCount(parsed, 'bestCombo', 0),
    bestWorlds: savedCount(parsed, 'bestWorlds', 0),
    coins: savedCount(parsed, 'coins', 0),
    runs: savedCount(parsed, 'runs', 0),
    kills: savedCount(parsed, 'kills', 0),
    tutorialDone: flag(parsed, 'tutorialDone', false),
    music: flag(parsed, 'music', true),
    effects: flag(parsed, 'effects', true),
    daily: dailyOf(parsed),
    run: runOf(parsed, oldRampage),
    feats: featsOf(parsed),
    ...readDemolitionTimes(parsed),
  };
}

function decode(raw: unknown) {
  const text =
    typeof raw === 'object' && raw !== null ? JSON.stringify(raw) : null;
  return parseFurySave(text);
}

/** Version one players earned kicks, but could never have spent them. */
function fromVersionOne(raw: unknown) {
  const save = decode(raw);
  if (save.run) delete save.run.tally.lastSpecial;
  return save;
}

/** Version two had Special receipts but could never have spent a somersault. */
function fromVersionTwo(raw: unknown) {
  const save = decode(raw);
  if (save.run) delete save.run.tally.lastDetonationStop;
  return save;
}

/** Keep the current bill intact, even with a partial charge. Its last act becomes the new move. */
function fromVersionThree(raw: unknown) {
  const save = decode(raw);
  const tally = save.run?.tally;
  if (tally) {
    const bills = completedBills(tally.lastSpecial?.uses ?? 0);
    if (bills) Object.assign(tally, { previousBills: bills });
  }
  return save;
}

function previousBills(raw: unknown) {
  if (typeof raw !== 'object' || raw === null) return 0;
  const run: unknown = Reflect.get(raw, 'run');
  if (typeof run !== 'object' || run === null) return 0;
  const tally: unknown = Reflect.get(run, 'tally');
  return typeof tally === 'object' && tally !== null
    ? savedCount(tally, 'previousBills', 0)
    : 0;
}

/** Count only broadcasts that really happened in the old ten-act cycle. */
function fromVersionFour(raw: unknown) {
  const save = decode(raw);
  if (!save.run) return save;
  const { tally, stop } = save.run;
  delete tally.orbitalAt;
  delete tally.pastOrbitals;
  const uses = tally.lastSpecial?.uses ?? 0;
  const bills = previousBills(raw);
  const offset = bills <= completedBills(uses) ? bills * OLD_BILL : 0;
  const paid = uses - CLUCK_AT - offset;
  const past = Math.floor(paid / (OLD_BILL + 1));
  if (past > 0) tally.pastOrbitals = past;
  const held = tally.hits > (tally.lastSpecial?.atHit ?? 0);
  if ((held || stop >= ORBITAL_STOP) && paid % (OLD_BILL + 1) === OLD_BILL)
    tally.orbitalAt = uses;
  return save;
}

/** Empty at the last checkpoint in old saves, which never recorded a partial gauge. */
function fromVersionFive(raw: unknown) {
  const save = decode(raw);
  if (save.run) delete save.run.rage;
  return save;
}

/** Preserve the exact icon already being charged. Empty meters get a fresh draw. */
function fromVersionSix(raw: unknown) {
  const save = decode(raw);
  const tally = save.run?.tally;
  if (tally) {
    delete tally.drawnSpecial;
    if (tally.hits > (tally.lastSpecial?.atHit ?? 0))
      tally.drawnSpecial = printedSpecial(tally);
  }
  return save;
}

/** Only partial bars could survive a checkpoint before a knockout could fill one. */
function fromVersionSeven(raw: unknown) {
  const save = decode(raw);
  if (save.run?.rage === 1) delete save.run.rage;
  return save;
}

/** Before AUTO was banked only Head Start could charge a cold opening. */
function fromVersionEight(raw: unknown) {
  const save = decode(raw);
  if (save.run) delete save.run.auto;
  return save;
}

/** Keep the old grin exactly once, without changing the player's lifetime hits. */
function fromVersionNine(raw: unknown) {
  const save = decode(raw);
  const tally = save.run?.tally;
  if (!tally) return save;
  const unspent = tally.hits - (tally.lastSpecial?.atHit ?? 0);
  const credit = Math.min(unspent, HALF_TEETH - unspent);
  if (credit > 0) tally.carriedKicks = credit;
  else delete tally.carriedKicks;
  return save;
}

/** Recover the move printed before checkpoints remembered their draw. */
function fromVersionTen(raw: unknown) {
  const save = decode(raw);
  if (save.run) restoreUnprintedSpecial(save.run);
  return save;
}

/** Double old half teeth once, including any remaining whole-tooth credit from v9. */
function fromVersionEleven(raw: unknown) {
  const save = decode(raw);
  const tally = save.run?.tally;
  if (!tally) return save;
  const kicks = tally.hits - (tally.lastSpecial?.atHit ?? 0);
  const carried = tally.carriedKicks ?? 0;
  const halves = kicks + (carried <= Math.min(OLD_KICKS, kicks) ? carried : 0);
  const extra = Math.min(FLAT_SPECIAL, 2 * halves) - kicks;
  if (extra > 0) tally.carriedKicks = extra;
  else delete tally.carriedKicks;
  return save;
}

/** A live v12 crossing could save a checkpoint, never a demolition time. */
function fromVersionTwelve(raw: unknown) {
  const save = decode(raw);
  delete save.demolition;
  return save;
}

/** A v13 loss kept a loaded bank. Ordinary arrivals retain every earned kick. */
function fromVersionThirteen(raw: unknown) {
  const save = decode(raw);
  if (save.run) delete save.run.tally.forfeitedAt;
  return save;
}

/** Earlier checkpoints did not record POWER recovery or the order of performances. */
function fromVersionFourteen(raw: unknown) {
  const save = decode(raw);
  if (save.run) {
    delete save.run.resting;
    delete save.run.tally.recent;
  }
  return save;
}

/** Keep a paid-up v15 bank at the new price without inventing hits on a partial charge. */
function fromVersionFifteen(raw: unknown) {
  const save = decode(raw);
  const run = save.run;
  if (run) protectSpecial(run.tally, FLAT_SPECIAL, run.stop);
  return save;
}

/** A v16 clear carried a partial or primed gauge, never a live streak. */
function fromVersionSixteen(raw: unknown) {
  const save = decode(raw);
  if (save.run) clearArrival(save.run);
  return save;
}

/** Version seventeen never measured the elapsed part of a tour. */
function fromVersionSeventeen(raw: unknown) {
  const save = fromVersionNineteen(raw);
  if (save.run) delete save.run.clock;
  return save;
}

/** Version eighteen recorded time but cannot prove an opening is still due. */
function fromVersionEighteen(raw: unknown) {
  const save = fromVersionNineteen(raw);
  if (save.run) delete save.run.pending;
  return save;
}

/** Only older envelopes may use the previous Rampage budget. */
function fromVersionNineteen(raw: unknown) {
  return restore(raw, true);
}

/** The host upgrades the original unwrapped save and every older envelope. */
export const FURY_SAVE: SaveSchema<FurySave> = {
  key: 'hoof-and-yeet:fury',
  version: 20,
  fresh: defaultFurySave,
  parse(raw) {
    const save = decode(raw);
    if (save.run) save.run = retryCheckpoint(save.run);
    return save;
  },
  migrate: {
    1: fromVersionOne,
    2: fromVersionTwo,
    3: fromVersionThree,
    4: fromVersionFour,
    5: fromVersionFive,
    6: fromVersionSix,
    7: fromVersionSeven,
    8: fromVersionEight,
    9: fromVersionNine,
    10: fromVersionTen,
    11: fromVersionEleven,
    12: fromVersionTwelve,
    13: fromVersionThirteen,
    14: fromVersionFourteen,
    15: fromVersionFifteen,
    16: fromVersionSixteen,
    17: fromVersionSeventeen,
    18: fromVersionEighteen,
    19: fromVersionNineteen,
  },
  legacy: [{ key: FURY_SAVE_KEY, toV1: (raw) => parseFurySave(raw) }],
};

/**
 * Folds what happened since the last banking into the save. `earlier` is the
 * tally at that point, so a retried level is never counted twice.
 */
export function bankFuryProgress(
  save: FurySave,
  now: Tally,
  earlier: Tally,
  level: number,
  day: string | null,
): FurySave {
  const previous = save.daily?.day === day ? save.daily.score : 0;
  return {
    ...save,
    best: Math.max(save.best, now.score),
    bestCombo: Math.max(save.bestCombo, now.bestCombo),
    bestWorlds: Math.max(save.bestWorlds, level),
    coins: save.coins + Math.max(0, now.coins - earlier.coins),
    kills: save.kills + Math.max(0, now.kills - earlier.kills),
    tutorialDone: save.tutorialDone || level > 0,
    daily: day ? { day, score: Math.max(previous, now.score) } : save.daily,
  };
}
