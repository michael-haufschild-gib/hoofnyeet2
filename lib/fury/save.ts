import { PERKS, type PerkId } from './perks';
import type { Checkpoint, Tally } from './types';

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

/** The browser's storage, or the reason it cannot be used. */
export type FuryVault =
  | { storage: Storage; problem?: undefined }
  | { storage?: undefined; problem: string };

/** Opens storage. Private windows and sandboxed frames report a problem. */
export function furyStorage(): FuryVault {
  try {
    return { storage: globalThis.localStorage };
  } catch (error) {
    return { problem: 'Storage is blocked: ' + String(error) };
  }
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

function tallyOf(source: object): Tally {
  return {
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
}

function perksOf(value: unknown): PerkId[] {
  if (!Array.isArray(value)) return [];
  const known = PERKS.map((entry) => entry.id);
  return known.flatMap((id) =>
    value.filter((entry) => entry === id).map(() => id),
  );
}

function featsOf(source: object) {
  const value: unknown = Reflect.get(source, 'feats');
  if (!Array.isArray(value)) return [];
  const ids = value.filter((entry) => typeof entry === 'string');
  return [...new Set(ids)].slice(0, 99);
}

function runOf(source: object): Checkpoint | null {
  const value: unknown = Reflect.get(source, 'run');
  if (typeof value !== 'object' || value === null) return null;
  const tally: unknown = Reflect.get(value, 'tally');
  if (typeof tally !== 'object' || tally === null) return null;
  return {
    seed: count(value, 'seed', 1),
    stop: count(value, 'stop', 0),
    tries: count(value, 'tries', 0),
    perks: perksOf(Reflect.get(value, 'perks')),
    tally: tallyOf(tally),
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

/** Reads the save; a blocked or unreadable store yields a fresh one. */
export function readFurySave(vault: FuryVault): FurySave {
  if (!vault.storage) return defaultFurySave();
  try {
    return parseFurySave(vault.storage.getItem(FURY_SAVE_KEY));
  } catch {
    return defaultFurySave();
  }
}

/** Writes the save. Returns the problem when the browser refused it. */
export function writeFurySave(vault: FuryVault, save: FurySave) {
  if (!vault.storage) return vault.problem;
  try {
    vault.storage.setItem(FURY_SAVE_KEY, JSON.stringify(save));
    return '';
  } catch (error) {
    return 'Progress was not saved: ' + String(error);
  }
}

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
    tutorialDone: true,
    daily: day ? { day, score: Math.max(previous, now.score) } : save.daily,
  };
}
