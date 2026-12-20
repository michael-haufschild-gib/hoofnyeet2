import { readRecentCommands } from './commands';
import type { Tally } from '../sim/types/career';
import { unspentKicks } from '../sim/types/career';
import {
  CLUCK_AT,
  OLD_BILL,
  ORBITAL_STOP,
  specialCost,
} from '../sim/types/special';
import { restorePrintedSpecial } from './printed';

/** Price through v15, also the cap on v11's doubled half teeth. */
export const FLAT_SPECIAL = 20;

/** Price before v10 and the floor on any valid payment. */
export const OLD_KICKS = 5;

/** Read a nonnegative counter from an untrusted save. */
export function savedCount(source: object, key: string, fallback: number) {
  const value: unknown = Reflect.get(source, key);
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

function tallyOf(source: object): Tally {
  const tally: Tally = {
    score: savedCount(source, 'score', 0),
    combo: 0,
    bestCombo: savedCount(source, 'bestCombo', 0),
    kills: savedCount(source, 'kills', 0),
    perfects: savedCount(source, 'perfects', 0),
    hits: savedCount(source, 'hits', 0),
    whiffs: savedCount(source, 'whiffs', 0),
    coins: savedCount(source, 'coins', 0),
    bosses: savedCount(source, 'bosses', 0),
    spared: savedCount(source, 'spared', 0),
    monstered: savedCount(source, 'monstered', 0),
    deaths: savedCount(source, 'deaths', 0),
    hurts: savedCount(source, 'hurts', 0),
    tricks: savedCount(source, 'tricks', 0),
    style: savedCount(source, 'style', 0),
  };
  const receipt: unknown = Reflect.get(source, 'lastSpecial');
  if (typeof receipt !== 'object' || !receipt) return tally;
  const atHit = savedCount(receipt, 'atHit', 0);
  const uses = savedCount(receipt, 'uses', 0);
  if (uses > 0 && uses * OLD_KICKS <= atHit && atHit <= tally.hits) {
    tally.lastSpecial = { atHit, uses };
  }
  return tally;
}

/** A saved unlock cannot defer the next laser beyond the carried act. */
function readOrbitals(tally: Tally, source: object, stop: number) {
  const uses = tally.lastSpecial?.uses ?? 0;
  const past = savedCount(source, 'pastOrbitals', 0);
  const available = Math.floor((uses - CLUCK_AT) / (OLD_BILL + 1));
  if (past > 0 && past <= available) tally.pastOrbitals = past;
  const slot = savedCount(source, 'orbitalAt', -1);
  const held = unspentKicks(tally) > 0;
  const carried = held && slot === uses && uses >= CLUCK_AT + OLD_BILL;
  const unlocked =
    stop >= ORBITAL_STOP && slot >= 0 && slot <= uses + (held ? 1 : 0);
  if (carried || unlocked) tally.orbitalAt = slot;
}

function readCredit(tally: Tally, source: object, stop: number) {
  const lost: unknown = Reflect.get(source, 'forfeitedAt');
  if (
    typeof lost === 'number' &&
    Number.isSafeInteger(lost) &&
    tally.deaths > 0 &&
    lost > (tally.lastSpecial?.atHit ?? 0) &&
    lost <= tally.hits
  ) {
    tally.forfeitedAt = lost;
  }
  const carried = savedCount(source, 'carriedKicks', 0);
  const unspent = unspentKicks(tally);
  if (!carried) return;
  const legacy =
    !tally.forfeitedAt &&
    carried <= Math.min(FLAT_SPECIAL - OLD_KICKS, 3 * unspent);
  const cost = specialCost(stop);
  // Even an old bank must leave at least five real hits for its next receipt.
  const limit = cost - OLD_KICKS;
  const full = carried <= limit && unspent + carried >= cost;
  if (limit > 0 && (legacy || full))
    tally.carriedKicks = Math.min(carried, limit);
}

/** Recover the live bank only after validating every receipt it depends on. */
export function readFuryTally(tally: object, stop: number) {
  const totals = tallyOf(tally);
  const recent = readRecentCommands(tally);
  if (recent) totals.recent = recent;
  readCredit(totals, tally, stop);
  readOrbitals(totals, tally, stop);
  restorePrintedSpecial(totals, tally, stop);
  const last: unknown = Reflect.get(tally, 'lastDetonationStop');
  if (
    typeof last === 'number' &&
    Number.isSafeInteger(last) &&
    last >= 0 &&
    last < stop
  )
    totals.lastDetonationStop = last;
  return totals;
}
