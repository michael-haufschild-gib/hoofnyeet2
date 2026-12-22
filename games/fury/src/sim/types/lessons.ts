import { beforeDeadline, KNOCKOUT_TIME } from '../tuning';
import { powerCount } from './footwork';
import type { FuryState } from './types';

/** Printed move number won at this stop. The first page arrives after nineteen clears. */
export function awardAfter({ seed, stop }: Pick<FuryState, 'stop' | 'seed'>) {
  const learned = powerCount(seed, stop + 1);
  return learned > powerCount(seed, stop) ? learned : 0;
}

/** The judges go first. The lesson can stay through a pick, or the short trip when the shop is sold out. */
export function awardWindow({
  phase,
  time,
  since,
}: Pick<FuryState, 'phase' | 'time' | 'since'>) {
  return (
    phase === 'travel' ||
    phase === 'pick' ||
    (phase === 'clear' && !beforeDeadline(time, since + KNOCKOUT_TIME))
  );
}
