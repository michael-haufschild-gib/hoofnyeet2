import type { DeepReadonly } from '../../../../../packages/core/src/index';
import {
  crowdSpan,
  FAN_STOP,
  fanMail,
  powerCount,
} from '../../sim/types/footwork';
import { bonusCoverTicks } from '../../sim/combat/special';
import { FOOTWORK, type FootCode } from '../../sim/footwork';
import { STEP } from '../../sim/tuning';
import type { FuryState } from '../../sim/types/types';

type Paused = DeepReadonly<FuryState>;
interface Notice {
  kind: 'ready' | 'rest' | 'fresh';
  label: string;
}

function notice(
  s: Paused,
  code: FootCode,
  recent: readonly FootCode[],
): Notice {
  const rest = s.meter.resting?.find((item) => item.code === code);
  if (rest)
    return {
      kind: 'rest',
      label: 'Rest ' + Math.ceil(rest.ticks * STEP) + 's in battle',
    };
  const bonus = bonusCoverTicks(s, code);
  const seconds = Math.round(bonus * STEP * 10) / 10;
  const cover = seconds ? '+' + seconds + 's cover' : 'usual cover';
  return recent.includes(code)
    ? { kind: 'ready', label: 'Ready · ' + cover }
    : { kind: 'fresh', label: 'Fresh · ' + cover };
}

function coverTip(s: Paused, next: number) {
  if (next < 0) return 'Rotate POWER moves for longer cover.';
  const number = '#' + String(next + 1).padStart(2, '0');
  const fresh = 'Fresh ' + number;
  if (
    s.stop < FAN_STOP ||
    s.pony.hearts <= 2 ||
    s.pony.hearts < s.pony.maxHearts
  )
    return fresh + ' in Moves. Repeats give less cover.';
  const turns = fanMail(s);
  if (!turns) return fresh + ' in Moves earns a fan to halve a heavy hit.';
  const when = turns === 1 ? ' next.' : ' within ' + turns + ' moves.';
  return 'Fan eats half a heavy hit. Try ' + fresh + when;
}

/** Keep the printed order. A return to the paused page can use the same numbers as Practice. */
export function coverGuide(s: Paused) {
  const span = crowdSpan(s.stop, s.seed);
  if (!span || s.phase === 'travel' || s.phase === 'demolition') return;
  const recent = s.tally.recent?.slice(-span) ?? [];
  const last = FOOTWORK.findIndex((move) => move.code === recent.at(-1));
  const rows = FOOTWORK.slice(0, powerCount(s.seed, s.stop)).map(({ code }) =>
    notice(s, code, recent),
  );
  let next = rows.findIndex((row, i) => i > last && row.kind === 'fresh');
  if (next < 0) next = rows.findIndex((row) => row.kind === 'fresh');
  const tip = coverTip(s, next);
  if (next < 0) next = rows.findIndex((row) => row.kind === 'ready');
  return { rows, at: Math.max(0, next), tip };
}
