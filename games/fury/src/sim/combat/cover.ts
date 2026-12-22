import type { DeepReadonly } from '../../../../../packages/core/src/index';
import { HEAVY_FROM, STEP } from '../tuning';
import { commandShow } from '../types/command';
import {
  crowdSpan,
  encoreGap,
  FAN_STOP,
  type FootCode,
} from '../types/footwork';
import type { SpecialAttack, SpecialBank } from '../types/special';
import type { FuryState } from '../types/types';

/** One full second of protection after the last scheduled strike. */
export const GUARD_TICKS = Math.round(1 / STEP);

/** Price the next contact against the crowd *before* adding it to the bill. */
export function bonusCoverTicks(s: DeepReadonly<FuryState>, code: FootCode) {
  if (s.stop < HEAVY_FROM) return 0;
  const bill = s.meter.scored;
  const first = !bill?.length || (bill.length === 1 && bill[0] === code);
  const base = first ? GUARD_TICKS : 2 * GUARD_TICKS;
  const span = crowdSpan(s.stop, s.seed);
  if (!span) return base;
  const recent = s.tally.recent;
  const gap = encoreGap(recent, code, recent?.length ?? 0);
  const rate = Math.min(1, gap / span);
  // Tenths of a second keep the figure in Moves exact.
  const tenth = GUARD_TICKS / 10;
  const bonus = (commandShow(code).tier - 1) * 4;
  // From level 101 the full show and its guard already cover most of a boss exchange.
  const extra =
    (base / tenth + bonus) / (s.stop >= FAN_STOP && s.phase === 'boss' ? 4 : 1);
  return tenth * Math.round(rate * rate * rate * extra);
}

/** Preserve the exact promised expiry even if another page pays or finishes first. */
export function earnCover(
  s: FuryState,
  move: SpecialAttack | NonNullable<SpecialBank['guard']>,
  code: FootCode,
) {
  const bonus = bonusCoverTicks(s, code);
  if (!bonus) return;
  const end =
    'untilTick' in move
      ? move.untilTick
      : move.startTick + commandShow(code).ticks + GUARD_TICKS;
  s.meter.protectedUntil = Math.max(s.meter.protectedUntil ?? 0, end + bonus);
}

/** Only the time left beyond the latest ordinary guard is passive protection. @hot */
export function afterglowTicks(s: FuryState) {
  const { guard, protectedUntil } = s.meter;
  return guard && protectedUntil
    ? Math.max(0, protectedUntil - guard.untilTick)
    : 0;
}
