import { stateHash } from '../../../packages/core/src/index';
import type { Outcome } from '../../../packages/host/src/index';
import { mergeDemolitionTimes, type DemolitionTime } from './save/demolition';
import { bankFuryProgress, type FurySave } from './save/save';
import { demolitionResult } from './sim/demolition';
import { bookOrbital, checkpointOf } from './sim/fresh';
import { withCrew } from './sim/gear/crew';
import { retryCheckpoint } from './sim/types/career';
import { RULES } from './sim/tuning';
import type { Demolition } from './sim/types/demolition';
import type { Checkpoint, FuryEvent, FuryState } from './sim/types/types';

/**
 * A second tab may take different loot at the same stop and seed. Compare
 * the whole checkpoint to the one on screen or about to settle a death.
 */
export function holdsFuryCheckpoint(
  saved: Checkpoint | null,
  from: Checkpoint,
  replacing?: Checkpoint | null,
  died = false,
) {
  // New alone may replace the checkpoint shown at the title on its first result.
  const loss = died ? 1 : 0;
  const first = from.stop === 0 && from.tries === loss;
  if (first && replacing !== undefined)
    return stateHash(saved) === stateHash(replacing);
  if (!saved) return first;
  // Loading restores crew and books the first fresh laser. A death advanced both counters.
  const expected = {
    ...saved,
    perks: withCrew(saved.perks, saved.stop),
    tries: saved.tries + loss,
    tally: { ...saved.tally, deaths: saved.tally.deaths + loss },
  };
  bookOrbital(expected.tally, saved.stop);
  return stateHash(expected) === stateHash(from);
}

/** Both a picked perk and a finished prop bank immediately. Only a death ends the run. */
export function furyOutcome(ev: FuryEvent): Outcome | null {
  if (ev.type === 'kick' && ev.demolition?.reaction === 'finish')
    return 'level';
  if (ev.type !== 'phase') return null;
  if (ev.phase === 'travel') return 'level';
  return ev.phase === 'dead' ? 'death' : null;
}

/** Previous best on the matching demolition in the current rules, in simulation ticks. */
export function demolitionBest(
  save: FurySave,
  round: Pick<Demolition, 'target' | 'lap'>,
) {
  return (
    save.demolition?.find(
      (time) =>
        time.target === round.target &&
        time.lap === round.lap &&
        time.rules === RULES,
    )?.ticks ?? null
  );
}

function withTimes(save: FurySave, times: readonly DemolitionTime[]): FurySave {
  const demolition = mergeDemolitionTimes(save.demolition, times);
  return !demolition || demolition === save.demolition
    ? save
    : { ...save, demolition };
}

/**
 * Bank a death, clear or record against the checkpoint this run played. Daily runs
 * share lifetime stats but never replace the endless checkpoint.
 */
export function bankFuryRun(
  save: FurySave,
  state: FuryState,
  daily: string | null,
  died: boolean,
  replacing?: Checkpoint | null,
): FurySave {
  if (
    !daily &&
    !holdsFuryCheckpoint(save.run, state.checkpoint, replacing, died)
  )
    return save;
  if (state.phase === 'demolition') {
    const round = state.demolition;
    if (died || !round || demolitionResult(round) !== 'wrecked') return save;
    const { target, lap, ticks } = round;
    return withTimes(save, [{ target, lap, ticks, rules: RULES }]);
  }
  const banked = bankFuryProgress(
    save,
    state.tally,
    state.checkpoint.tally,
    state.stop + (died ? 0 : 1),
    daily,
  );
  const runs = save.runs + (died ? 1 : 0);
  const feats = [...new Set([...save.feats, ...state.feats])];
  if (daily) return { ...banked, runs, feats };
  const run = died
    ? retryCheckpoint(state.checkpoint)
    : checkpointOf(state, 'next');
  return { ...banked, runs, feats, run };
}

function latestDaily(a: FurySave['daily'], b: FurySave['daily']) {
  if (!a) return b;
  if (!b) return a;
  if (a.day === b.day) return a.score > b.score ? a : b;
  return a.day > b.day ? a : b;
}

/** Keep local earnings after a failed write if the other tab only changed settings or played Daily. */
export function recoverFurySave(
  before: FurySave,
  held: FurySave,
  latest: FurySave,
): FurySave {
  // A changed checkpoint supersedes local loot. Its owner can still keep the quicker time.
  const merged = withTimes(latest, held.demolition ?? []);
  if (stateHash(before.run) !== stateHash(latest.run)) return merged;
  const earned = (key: 'coins' | 'kills' | 'runs') =>
    latest[key] + Math.max(0, held[key] - before[key]);
  return {
    ...merged,
    run: held.run,
    best: Math.max(held.best, latest.best),
    bestCombo: Math.max(held.bestCombo, latest.bestCombo),
    bestWorlds: Math.max(held.bestWorlds, latest.bestWorlds),
    coins: earned('coins'),
    kills: earned('kills'),
    runs: earned('runs'),
    tutorialDone: held.tutorialDone || latest.tutorialDone,
    feats: [...new Set([...latest.feats, ...held.feats])],
    daily: latestDaily(held.daily, latest.daily),
  };
}
