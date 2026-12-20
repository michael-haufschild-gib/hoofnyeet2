import { retryTicks } from './types/career';
import type { Checkpoint, FuryClock } from './types/career';
import type { FuryState } from './types/types';

/** The active level owns the clock until the checkpoint takes its final reading. */
export function openingClock(entry: Checkpoint | null, restarted?: FuryClock) {
  const paid = restarted ?? entry?.clock;
  return {
    live: paid
      ? { ...paid }
      : { runTicks: 0, levelTicks: 0, partial: entry !== null },
  };
}

/** Separate snapshots keep cards and logged Pause restarts independent of live play. */
export function furyClock(s: FuryState): FuryClock {
  if ('live' in s.watch) {
    const { runTicks, levelTicks, partial } = s.watch.live;
    return {
      runTicks: runTicks + (s.demolition?.ticks ?? 0),
      levelTicks,
      partial,
    };
  }
  if (!s.checkpoint.clock) throw new Error('Missing final time');
  return { ...s.checkpoint.clock };
}

/** The outcome tick belongs to the fight. The result screens and road do not. */
export function tickFuryClock(s: FuryState) {
  if (!('live' in s.watch)) return;
  switch (s.phase) {
    case 'intro':
    case 'wave':
    case 'lull':
    case 'boss':
      s.watch.live.levelTicks++;
      s.watch.live.runTicks++;
      break;
  }
}

type Receipt = Pick<Checkpoint, 'clock' | 'pending'>;

/** Time and any unplayed opening change together on the same save publication. */
export function copyFuryTime(to: Receipt, from: Receipt) {
  if (from.clock) to.clock = from.clock;
  else delete to.clock;
  if (from.pending) to.pending = from.pending;
  else delete to.pending;
}

/** The next launch must play the rest of the count or restart the unfinished prop. */
export function parkFuryTime(entry: Checkpoint, s: FuryState) {
  const next = { ...entry, clock: furyClock(s) };
  if (s.demolition) next.pending = 'demolition';
  else if (s.goTick && s.goTick > s.step) next.pending = s.goTick - s.step;
  else delete next.pending;
  return next;
}

/** Save the reading and preserve the exact entry for the host's cross-tab comparison. */
export function closeFuryClock(s: FuryState) {
  const prior = {};
  copyFuryTime(prior, s.checkpoint);
  const next = { ...s.checkpoint, clock: furyClock(s) };
  if (s.demolition) delete next.pending;
  else next.pending = retryTicks(s.stop);
  s.watch = { prior };
  s.checkpoint = next;
}

/** The settlement must own the exact checkpoint that opened this fight or prop. */
export function entryReceipt(s: FuryState) {
  if ('live' in s.watch) return s.checkpoint;
  const entry = { ...s.checkpoint };
  copyFuryTime(entry, s.watch.prior);
  return entry;
}
