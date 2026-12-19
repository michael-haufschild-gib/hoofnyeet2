import type { SaveSchema } from '../../../../packages/core/src/index';
import {
  CLUCK_AT,
  OLD_BILL,
  ORBITAL_STOP,
  SPECIAL_COOLDOWN_TICKS,
  SPECIAL_COST,
  SPECIAL_POOL,
  type SpecialId,
  regularSpecials,
} from '../sim/types/special';
import { SUPERS } from '../sim/types/auto';
import { canTakePerk, PERK_IDS, type PerkId } from '../sim/types/perk-ids';
import { printedSpecial, restoreUnprintedSpecial } from './printed';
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

// Existing runs can have receipts from both prices, all at the original cost or more.
const OLD_KICKS = 5;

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
  if (uses > 0 && uses * OLD_KICKS <= atHit && atHit <= tally.hits) {
    tally.lastSpecial = { atHit, uses };
    const cooldown = count(source, 'cooldownTicks', 0);
    if (cooldown > 0 && cooldown <= SPECIAL_COOLDOWN_TICKS)
      tally.cooldownTicks = cooldown;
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

/** A saved unlock cannot defer the next laser beyond the carried act. */
function readOrbitals(tally: Tally, source: object, stop: number) {
  const uses = tally.lastSpecial?.uses ?? 0;
  const past = count(source, 'pastOrbitals', 0);
  const available = Math.floor((uses - CLUCK_AT) / (OLD_BILL + 1));
  if (past > 0 && past <= available) tally.pastOrbitals = past;
  const slot = count(source, 'orbitalAt', -1);
  const held =
    !tally.cooldownTicks && tally.hits > (tally.lastSpecial?.atHit ?? 0);
  const carried = held && slot === uses && uses >= CLUCK_AT + OLD_BILL;
  const unlocked =
    stop >= ORBITAL_STOP && slot >= 0 && slot <= uses + (held ? 1 : 0);
  if (carried || unlocked) tally.orbitalAt = slot;
}

/** A checkpoint can carry its draw, but never a locked act or an alternative to the debut. */
function readDraw(tally: Tally, source: object, stop: number) {
  const raw: unknown = Reflect.get(source, 'drawnSpecial');
  const id = SPECIAL_POOL.find((move) => move === raw);
  if (!id || !tally.hits) return;
  if (hasDraw(tally, stop, id)) tally.drawnSpecial = id;
}

function hasDraw(tally: Tally, stop: number, id: SpecialId) {
  const paid = tally.lastSpecial?.uses ?? 0;
  const debut = tally.orbitalAt;
  const seen = debut !== undefined && paid > debut;
  const receipts = paid - (tally.pastOrbitals ?? 0) - Number(seen);
  return id === 'orbital'
    ? paid === debut || (seen && stop >= ORBITAL_STOP)
    : paid !== debut && SPECIAL_POOL.indexOf(id) < regularSpecials(receipts);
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

function runOf(source: object): Checkpoint | null {
  const value: unknown = Reflect.get(source, 'run');
  if (typeof value !== 'object' || value === null) return null;
  const tally: unknown = Reflect.get(value, 'tally');
  if (typeof tally !== 'object' || tally === null) return null;
  const stop = count(value, 'stop', 0);
  const perks = perksOf(Reflect.get(value, 'perks'));
  const totals = tallyOf(tally);
  const carried = count(tally, 'carriedKicks', 0);
  const unspent = totals.hits - (totals.lastSpecial?.atHit ?? 0);
  if (carried > 0 && carried <= Math.min(OLD_KICKS, unspent))
    totals.carriedKicks = carried;
  readOrbitals(totals, tally, stop);
  readDraw(totals, tally, stop);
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
    ...bankedRage(value, stop, totals),
    ...(totals.bosses > 0 ? bankedAuto(value, stop, perks) : {}),
    perks,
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
    ? count(tally, 'previousBills', 0)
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
  const credit = Math.min(unspent, SPECIAL_COST - unspent);
  if (credit > 0) tally.carriedKicks = credit;
  else delete tally.carriedKicks;
  return save;
}

/** No older receipt owes time, even when the player just spent their last ten kicks. */
function fromVersionTen(raw: unknown) {
  const save = decode(raw);
  if (save.run) {
    delete save.run.tally.cooldownTicks;
    restoreUnprintedSpecial(save.run);
  }
  return save;
}

/** The host upgrades the original unwrapped save and every older envelope. */
export const FURY_SAVE: SaveSchema<FurySave> = {
  key: 'hoof-and-yeet:fury',
  version: 11,
  fresh: defaultFurySave,
  parse: decode,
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
