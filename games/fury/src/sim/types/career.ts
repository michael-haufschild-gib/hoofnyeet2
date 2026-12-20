import { LESSON_STOPS, STEP } from '../tuning';
import type { RunningRampage } from './arrival';
import type { SuperId } from './auto';
import type { CommandRest, FootCode, Side } from './footwork';
import type { PerkId } from './perk-ids';
import { ORBITAL_STOP, specialCost, type SpecialId } from './special';

/** Run totals shown on the results card. */
export interface Tally {
  /** Oldest first. Replace as a unit so a loss leaves the entry history intact. */
  recent?: FootCode[];
  score: number;
  combo: number;
  bestCombo: number;
  kills: number;
  perfects: number;
  hits: number;
  /** One-use credit for old save teeth or an earned bank at a lower price. */
  carriedKicks?: number;
  /** Last real kick in a bank lost on death, until the next paid SPECIAL. */
  forfeitedAt?: number;
  /** Replaced on contact so every checkpoint keeps its own charge. */
  lastSpecial?: { readonly atHit: number; readonly uses: number };
  /** Selected on payment, using the move that just hit as the one to exclude. */
  drawnSpecial?: SpecialId;
  /** Paid slot reserved on entering level 20. Travelling with a full bank does not move it. */
  orbitalAt?: number;
  /** Lasers from the v4 rotation never count towards the nine regular moves. */
  pastOrbitals?: number;
  /** The cooldown carries through checkpoints, never a failed attempt. */
  lastDetonationStop?: number;
  whiffs: number;
  coins: number;
  bosses: number;
  spared: number;
  monstered: number;
  deaths: number;
  /** Hits the pony has taken. */
  hurts: number;
  tricks: number;
  /** Three rank points for every S, two for an A, one for a B. */
  style: number;
}

/** The grade a finished level earns. */
export type Rank = 'S' | 'A' | 'B' | 'C';

/** Total scored time and the part spent on this level, in whole simulation ticks. */
export interface FuryClock {
  runTicks: number;
  levelTicks: number;
  /** Earlier stops were skipped or played before this campaign had a clock. */
  partial: boolean;
}

/** Seconds of scenery before control or the first countdown number. */
export function revealSeconds(stop: number) {
  return stop < LESSON_STOPS ? 1.2 : 0.55;
}

/** Ticks from a fresh retry through GO. An interrupted retry can owe fewer. */
export function retryTicks(stop: number) {
  return Math.round((3 + revealSeconds(stop)) / STEP);
}

/** The start of the current level is the recovery point after a death. */
export interface Checkpoint {
  seed: number;
  stop: number;
  /** Deaths on this level so far. Enough of them earn some pity. */
  tries: number;
  /** Paid time survives forfeited loot, retries and Continue. */
  clock?: FuryClock;
  /** Unplayed ticks through GO, or the prop still due before this stop. */
  pending?: number | 'demolition';
  /** Earned fraction of the next Rampage at the start of the level. */
  rage?: number;
  /** Unfinished trick at a winning crossing. */
  tape?: Side[];
  /** Time still on the clock when the next stop opens. */
  rampage?: RunningRampage;
  /** Active combat ticks still owed on arrival. A failed attempt cannot spend them. */
  resting?: CommandRest[];
  /** A partial AUTO charge or the loaded weapon, including its last free reload. */
  auto?: number | { readonly weapon: SuperId; readonly copy: boolean };
  perks: PerkId[];
  tally: Tally;
}

/** A late start keeps its borrowed gear but owes a clear before it earns records for that gear or stop. */
export function earnedStanding(entry: Checkpoint) {
  return !entry.clock?.partial || entry.tally.bosses > 0;
}

/**
 * Extra hits the pony can take after dying on one level `tries` times, up to
 * the `cap` that level allows.
 */
export function pityFor(tries: number, cap = 3) {
  return Math.min(cap, Math.floor(tries / 2));
}

/** Earned since the last payment or loss, without counting a migration credit. */
export function unspentKicks(tally: Tally) {
  return tally.hits - (tally.forfeitedAt ?? tally.lastSpecial?.atHit ?? 0);
}

/** The price may rise on the bus. A ready move stays ready without inflating the hit tally. */
export function protectSpecial(tally: Tally, previous: number, stop: number) {
  const price = specialCost(stop);
  if (price <= previous) return;
  const unpaid = unspentKicks(tally);
  const bank = unpaid + (tally.carriedKicks ?? 0);
  if (bank >= previous && bank < price) tally.carriedKicks = price - unpaid;
}

/** A loss or an older save has no active streak to restore. */
export function clearArrival(entry: Checkpoint) {
  entry.tally.combo = 0;
  delete entry.tape;
  delete entry.rampage;
}

/** Keep the entry receipt intact until the save conflict check has seen it. */
export function retryCheckpoint(entry: Checkpoint): Checkpoint {
  if (!entry.tries) return entry;
  const tally = { ...entry.tally };
  const next = { ...entry, tally };
  clearArrival(next);
  if (!tally.deaths) return next;
  delete next.rage;
  delete tally.carriedKicks;
  const uses = tally.lastSpecial?.uses ?? 0;
  if (unspentKicks(tally) > 0) tally.forfeitedAt = tally.hits;
  // The pre-tour broadcast was available only for as long as its old credit lasted.
  if (entry.stop < ORBITAL_STOP && tally.orbitalAt !== undefined) {
    delete tally.orbitalAt;
    delete tally.drawnSpecial;
  }
  // A carried bank can no longer stand in front of the first level-20 laser.
  if (entry.stop >= ORBITAL_STOP && tally.orbitalAt === uses + 1) {
    tally.orbitalAt = uses;
    delete tally.drawnSpecial;
  }
  return next;
}
