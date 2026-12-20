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

/** Save the reading and keep the original clock for the host's cross-tab comparison. */
export function closeFuryClock(s: FuryState) {
  const clock = furyClock(s);
  s.watch = { prior: s.checkpoint.clock ?? null };
  s.checkpoint = { ...s.checkpoint, clock };
}

/** The settlement must own the exact checkpoint that opened this fight or prop. */
export function entryReceipt(s: FuryState) {
  if ('live' in s.watch) return s.checkpoint;
  const entry = { ...s.checkpoint };
  if (s.watch.prior) entry.clock = s.watch.prior;
  else delete entry.clock;
  return entry;
}
