import type { SaveSchema } from '../../../../packages/core/src/index';
import { CLUCK_AT, OLD_BILL, SPECIAL_COST } from '../sim/types/special';
import { canTakePerk, PERK_IDS, type PerkId } from '../sim/types/perk-ids';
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

function count(source: object, key: string, fallback: number) {
  const value: unknown = Reflect.get(source, key);
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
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
  return { day, score: count(value, 'score', 0) };
}

function completedBills(uses: number) {
  return Math.max(0, Math.floor((uses - CLUCK_AT) / OLD_BILL));
}

function tallyOf(source: object): Tally {
  const tally: Tally = {
    score: count(source, 'score', 0),
    combo: 0,
    bestCombo: count(source, 'bestCombo', 0),
    kills: count(source, 'kills', 0),
    perfects: count(source, 'perfects', 0),
    hits: count(source, 'hits', 0),
    whiffs: count(source, 'whiffs', 0),
    coins: count(source, 'coins', 0),
    bosses: count(source, 'bosses', 0),
    spared: count(source, 'spared', 0),
    monstered: count(source, 'monstered', 0),
    deaths: count(source, 'deaths', 0),
    hurts: count(source, 'hurts', 0),
    tricks: count(source, 'tricks', 0),
    style: count(source, 'style', 0),
  };
  const receipt: unknown = Reflect.get(source, 'lastSpecial');
  if (typeof receipt !== 'object' || !receipt) return tally;
  const atHit = count(receipt, 'atHit', 0);
  const uses = count(receipt, 'uses', 0);
  if (uses > 0 && uses * SPECIAL_COST <= atHit && atHit <= tally.hits) {
    tally.lastSpecial = { atHit, uses };
    const bills = count(source, 'previousBills', 0);
    if (bills > 0 && bills <= completedBills(uses)) tally.previousBills = bills;
  }
  return tally;
}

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

function runOf(source: object): Checkpoint | null {
  const value: unknown = Reflect.get(source, 'run');
  if (typeof value !== 'object' || value === null) return null;
  const tally: unknown = Reflect.get(value, 'tally');
  if (typeof tally !== 'object' || tally === null) return null;
  const stop = count(value, 'stop', 0);
  const totals = tallyOf(tally);
  const last: unknown = Reflect.get(tally, 'lastDetonationStop');
  if (
    typeof last === 'number' &&
    Number.isSafeInteger(last) &&
    last >= 0 &&
    last < stop
  )
    totals.lastDetonationStop = last;
  return {
    seed: count(value, 'seed', 1),
    stop,
    tries: count(value, 'tries', 0),
    perks: perksOf(Reflect.get(value, 'perks')),
    tally: totals,
  };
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
  if (typeof parsed !== 'object' || parsed === null) return base;
  return {
    best: count(parsed, 'best', 0),
    bestCombo: count(parsed, 'bestCombo', 0),
    bestWorlds: count(parsed, 'bestWorlds', 0),
    coins: count(parsed, 'coins', 0),
    runs: count(parsed, 'runs', 0),
    kills: count(parsed, 'kills', 0),
    tutorialDone: flag(parsed, 'tutorialDone', false),
    music: flag(parsed, 'music', true),
    effects: flag(parsed, 'effects', true),
    daily: dailyOf(parsed),
    run: runOf(parsed),
    feats: featsOf(parsed),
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
    if (bills) tally.previousBills = bills;
  }
  return save;
}

/** The host upgrades the original unwrapped save and every older envelope. */
export const FURY_SAVE: SaveSchema<FurySave> = {
  key: 'hoof-and-yeet:fury',
  version: 4,
  fresh: defaultFurySave,
  parse: decode,
  migrate: { 1: fromVersionOne, 2: fromVersionTwo, 3: fromVersionThree },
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
