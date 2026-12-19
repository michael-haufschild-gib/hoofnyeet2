import { stateHash } from '../../../packages/core/src/index';
import { bankFuryProgress, type FurySave } from './save/save';
import { bookOrbital, checkpointOf } from './sim/fresh';
import { withCrew } from './sim/gear/crew';
import type { Checkpoint, FuryState } from './sim/types/types';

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

/**
 * Bank a death or a clear against the checkpoint this run played. Daily runs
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
  const run = died ? state.checkpoint : checkpointOf(state, 'next');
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
  if (stateHash(before.run) !== stateHash(latest.run)) return latest;
  const earned = (key: 'coins' | 'kills' | 'runs') =>
    latest[key] + Math.max(0, held[key] - before[key]);
  return {
    ...latest,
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
