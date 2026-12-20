import { retryTicks } from '../sim/types/career';
import { demolitionStop } from '../sim/types/demolition';
import type { Checkpoint } from '../sim/types/types';

// Even a corrupted file must leave headroom for exact increments.
function ticks(n: unknown): n is number {
  return (
    typeof n === 'number' &&
    Number.isSafeInteger(n) &&
    n >= 0 &&
    n <= Number.MAX_SAFE_INTEGER / 2
  );
}

function readPending(run: Checkpoint, source: object) {
  const pending: unknown = Reflect.get(source, 'pending');
  if (
    pending === 'demolition' &&
    !run.tries &&
    run.clock?.levelTicks === 0 &&
    demolitionStop(run.stop)
  )
    run.pending = pending;
  if (
    run.tries &&
    ticks(pending) &&
    pending > 0 &&
    pending <= retryTicks(run.stop)
  )
    run.pending = pending;
}

/** Keep a coherent pair or start timing this checkpoint as a partial run. */
export function readFuryClock(run: Checkpoint, source: object) {
  const clock: unknown = Reflect.get(source, 'clock');
  if (!clock || typeof clock !== 'object') return;
  const runTicks: unknown = Reflect.get(clock, 'runTicks');
  const levelTicks: unknown = Reflect.get(clock, 'levelTicks');
  const partial: unknown = Reflect.get(clock, 'partial');
  if (!ticks(runTicks) || !ticks(levelTicks) || levelTicks > runTicks) return;
  if (!run.stop && runTicks !== levelTicks) return;
  if (typeof partial !== 'boolean') return;
  run.clock = { runTicks, levelTicks, partial };
  readPending(run, source);
}
