import { STRIKE } from '../../sim/tuning';
import type { FuryEvent, Side } from '../../sim/types/types';

type Impact = Extract<FuryEvent, { type: 'hit' | 'bonk' }>;

function earned(e: FuryEvent, paid: boolean): e is Impact {
  if (e.type === 'hit') return !!e.footwork;
  return e.type === 'bonk' && paid && e.guarded === 'saved';
}

/** A stroke per lane hit this tick. The receipt alone doesn't tell us where the blow landed. */
export function powerStrokes(
  set: { strike(side: Side, x: number, time: number): void },
  time: number,
  events: readonly FuryEvent[],
) {
  let paid = false;
  let first: Side | undefined;
  for (const e of events) {
    if (e.type === 'footwork') paid = true;
    if (!earned(e, paid) || first === e.side) continue;
    set.strike(e.side, e.type === 'hit' ? e.x : e.side * STRIKE, time);
    if (first) return;
    first = e.side;
  }
}
