import { applyFury, type FuryAction } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { stepOnce } from '../support/fury-bot';

/** Directly stage a venue without mutators or automatic weapons stealing the hit. */
export function stageWave(level: number) {
  const s = createFury({ seed: 611 });
  s.phase = 'wave';
  s.stop = level - 1;
  s.checkpoint.stop = s.stop;
  return s;
}

/** Play a chord through the same inbox as the player. */
export function venueTick(s: FuryState, ...actions: FuryAction[]) {
  for (const action of actions) applyFury(s, action);
  return stepOnce(s);
}

/** Physical effects excluding general hits, flips, launches and kills. */
export function venueEvents(events: FuryEvent[]) {
  return events.filter((e) => e.type === 'stage');
}
