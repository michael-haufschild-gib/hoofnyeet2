import type { DeepReadonly } from '../../../../../packages/core/src/index';
import {
  crowdSpan,
  encoreGap,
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

function coverSeconds(s: Paused, code: FootCode) {
  return Math.round(bonusCoverTicks(s, code) * STEP * 10) / 10;
}

function notice(
  s: Paused,
  code: FootCode,
  recent?: readonly FootCode[],
): Notice {
  const rest = s.meter.resting?.find((item) => item.code === code);
  if (rest)
    return {
      kind: 'rest',
      label: 'Rest ' + Math.ceil(rest.ticks * STEP) + 's in battle',
    };
  if (!recent) return { kind: 'ready', label: 'Ready' };
  const seconds = coverSeconds(s, code);
  const cover = seconds ? '+' + seconds + 's cover' : 'usual cover';
  return recent.includes(code)
    ? { kind: 'ready', label: 'Ready · ' + cover }
    : { kind: 'fresh', label: 'Fresh · ' + cover };
}

// The first entry in the rest queue expires next, even across Again.
function earlyBook(s: Paused) {
  const first = s.meter.resting?.[0];
  if (!first) return;
  const book = FOOTWORK.slice(0, powerCount(s.seed, s.stop));
  const rows = book.map(({ code }) => notice(s, code));
  const ready = rows.findIndex((row) => row.kind === 'ready');
  const at =
    ready >= 0 ? ready : book.findIndex((move) => move.code === first.code);
  if (at < 0) return;
  const page = '#' + String(at + 1).padStart(2, '0');
  const tip =
    ready >= 0
      ? page + ' is ready. Rest counts down in battle.'
      : page + ' returns in ' + Math.ceil(first.ticks * STEP) + 's of battle.';
  return { at, tip, rows };
}

function freshName(at: number) {
  return 'Fresh #' + String(at + 1).padStart(2, '0');
}

function coverTip(s: Paused, next: number) {
  if (next < 0) return 'Rotate POWER moves for longer cover.';
  const fresh = freshName(next);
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

function openerTip(s: Paused, next: number) {
  const level = 'Level ' + (s.stop + 1) + ' · ';
  const code = FOOTWORK[next]?.code;
  if (!code) return level + 'Rotate POWER moves for longer cover.';
  return (
    level +
    'Open with ' +
    freshName(next) +
    ' for +' +
    coverSeconds(s, code) +
    's cover.'
  );
}

/** Price the next fight between stops. The ticket owns new pages until arrival. */
export function coverGuide(state: Paused) {
  if (state.phase === 'demolition') return;
  const between =
    state.phase === 'clear' ||
    state.phase === 'pick' ||
    state.phase === 'travel';
  const s = between
    ? { ...state, stop: state.stop + 1, meter: { ...state.meter, scored: [] } }
    : state;
  const span = crowdSpan(s.stop, s.seed);
  if (!span) return earlyBook(state);
  const recent = s.tally.recent?.slice(-span) ?? [];
  const last = FOOTWORK.findIndex((move) => move.code === recent.at(-1));
  const rows = FOOTWORK.slice(0, powerCount(state.seed, state.stop)).map(
    ({ code }) => notice(s, code, recent),
  );
  let next = rows.findIndex((row, i) => i > last && row.kind === 'fresh');
  if (next < 0) next = rows.findIndex((row) => row.kind === 'fresh');
  const tip = between ? openerTip(s, next) : coverTip(s, next);
  if (next < 0) next = rows.findIndex((row) => row.kind === 'ready');
  return { rows, at: Math.max(0, next), tip };
}

/** Again restores the entry rests and receipts, dropping this fight’s performance bonus. */
export function freshRetryTip(s: Paused) {
  const { tries, tally, resting } = s.checkpoint;
  if (s.phase !== 'dead' || tries < 2 || !s.meter.scored?.length) return;
  const recent = s.tally.recent ?? [];
  const span = crowdSpan(s.stop, s.seed);
  const repeat = s.meter.scored.some(
    (code) => encoreGap(recent, code, recent.lastIndexOf(code)) < span,
  );
  if (!repeat) return;
  const retry = { ...s, tally, meter: { ...s.meter, resting, scored: [] } };
  const page = coverGuide(retry);
  if (!page || page.rows[page.at]?.kind !== 'fresh') return;
  const code = FOOTWORK[page.at]?.code;
  if (!code || recent.includes(code)) return;
  return (
    'Thumbs on strike? Pause → Moves before GO. ' +
    freshName(page.at) +
    ' adds ' +
    coverSeconds(retry, code) +
    's cover.'
  );
}
