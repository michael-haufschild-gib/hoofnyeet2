import { type Signal, stateHash } from '../../../packages/core/src/index';
import type { Outcome } from '../../../packages/host/src/index';
import { mergeDemolitionTimes, type DemolitionTime } from './save/demolition';
import { bankFuryProgress, type FurySave } from './save/save';
import { copyFuryTime, entryReceipt, parkFuryTime } from './sim/clock';
import { demolitionResult } from './sim/demolition';
import { bookOrbital, checkpointOf } from './sim/fresh';
import { withCrew } from './sim/gear/crew';
import { retryCheckpoint } from './sim/types/career';
import { RULES } from './sim/tuning';
import type { Demolition } from './sim/types/demolition';
import type { Checkpoint, FuryEvent, FuryState } from './sim/types/types';

/** A New run may replace only the tour selected at launch, only at its starting stop. */
export type FuryReplacement = {
  readonly stop: number;
  readonly previous: Checkpoint | null;
};

/**
 * Only a local clock update reuses the previous tally. A peer save always
 * decodes a fresh one, even if both attempts lasted exactly the same time.
 */
export function watchFuryTime(
  save: Signal<FurySave>,
  owner: { parked?: Checkpoint },
) {
  let previous = save.get().run;
  return save.subscribe(({ run }) => {
    if (run && previous !== run && run.tally === previous?.tally)
      owner.parked = run;
    previous = run;
  });
}

/**
 * A second tab may take different loot at the same stop and seed. Compare
 * the whole checkpoint to the one on screen or about to settle a death.
 */
export function holdsFuryCheckpoint(
  saved: Checkpoint | null,
  from: Checkpoint,
  replacing?: FuryReplacement,
  died = false,
  parked?: Checkpoint,
) {
  const loss = died ? 1 : 0;
  const first = from.tries === loss;
  if (first && replacing?.stop === from.stop)
    return stateHash(saved) === stateHash(replacing.previous);
  if (!saved) return first && from.stop === 0;
  // Loading restores crew and books the first fresh laser. A death advanced both counters.
  const expected = {
    ...saved,
    perks: withCrew(saved.perks, saved.stop),
    tries: saved.tries + loss,
    tally: { ...saved.tally, deaths: saved.tally.deaths + loss },
  };
  if (parked && stateHash(saved) === stateHash(parked))
    copyFuryTime(expected, from);
  bookOrbital(expected.tally, saved.stop);
  return stateHash(expected) === stateHash(from);
}

/** Both a picked perk and a finished prop bank immediately. Only a death ends the run. */
export function furyOutcome(ev: FuryEvent): Outcome | null {
  if (ev.type === 'demolition-timeout') return 'level';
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

// Settle the crossing in place. The paid checkpoint will receive the next death.
function bankDemolition(
  save: FurySave,
  state: FuryState,
  daily: string | null,
) {
  const round = state.demolition;
  if (!round) return save;
  const result = demolitionResult(round);
  if (result === 'playing') return save;
  let paid = save;
  if (!daily && save.run) {
    const run = { ...save.run };
    copyFuryTime(run, state.checkpoint);
    paid = { ...save, run };
  }
  if (result === 'timeout') return paid;
  const { target, lap, ticks } = round;
  return withTimes(paid, [{ target, lap, ticks, rules: RULES }]);
}

// Again and Continue retain the late start's empty boss tally until the
// player earns the first clear. Only then can this tour set a level record.
function clearedStops(state: FuryState, died: boolean) {
  if (!died) return state.stop + 1;
  const { clock, tally } = state.checkpoint;
  return clock?.partial && !tally.bosses ? 0 : state.stop;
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
  replacing?: FuryReplacement,
  parked?: Checkpoint,
): FurySave {
  if (
    !daily &&
    !holdsFuryCheckpoint(save.run, entryReceipt(state), replacing, died, parked)
  )
    return save;
  if (state.phase === 'demolition')
    return died ? save : bankDemolition(save, state, daily);
  const banked = bankFuryProgress(
    save,
    state.tally,
    state.checkpoint.tally,
    clearedStops(state, died),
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

/** Flee retains the spent ticks and any unplayed opening. New must earn a result before replacing an older run. */
export function bankFuryTime(
  save: FurySave,
  state: FuryState,
  daily: string | null,
  replacing?: FuryReplacement,
  parked?: Checkpoint,
) {
  const { run } = save;
  if (daily || !run || state.phase === 'travel' || !('live' in state.watch))
    return save;
  if (replacing?.stop === state.stop && !state.checkpoint.tries) return save;
  if (!holdsFuryCheckpoint(run, state.checkpoint, undefined, false, parked))
    return save;
  const paid = parkFuryTime(run, state);
  if (paid.clock.runTicks <= (run.clock?.runTicks ?? 0)) return save;
  return { ...save, run: paid };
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
