import { TITLE_TRACK, trackBeat, rollingBeat } from './music';
import { STEP } from '../tuning';
import type { FootPress } from '../types/footwork';

/** A title rehearsal can travel through the tour. */
export const REHEARSAL_BEAT = trackBeat(TITLE_TRACK, 1);

// The last tap can finish a rhythm but cannot change it. A late finish on
// an ordinary count must not shift a long sequence onto the slower count.
function closer(heard: number, song: number, beat: number) {
  const distance = Math.abs(heard - beat);
  if (distance >= Math.abs(heard - song)) return false;
  return beat === REHEARSAL_BEAT || distance < Math.abs(heard - REHEARSAL_BEAT);
}

// A consistent count can straddle frame boundaries by up to a full 30 Hz frame.
// A late left thumb reaching POWER must never push the final SPECIAL later.
const FRAME = 4;
const REACH = 8 * FRAME;
const TITLE_REACH = 6 * FRAME + REACH;

function sameThumb(previous: FootPress, edge: FootPress) {
  return previous.key === 'L' && edge.key === 'P';
}

function latestPress(
  first: FootPress,
  last: FootPress,
  beat: number,
  stop: number,
  crossing: boolean,
) {
  if (!crossing) return stop;
  if (beat !== REHEARSAL_BEAT) return last.tick + REACH;
  return first.beat < REHEARSAL_BEAT ? first.tick + TITLE_REACH : stop;
}

function starter(
  tape: readonly FootPress[],
  from: number,
  first: FootPress,
  beat: number,
) {
  let last = first;
  let low = 0;
  let high = 0;
  for (let i = 1; i <= 3; i++) {
    const edge = tape[from + i];
    const offset = i * (beat / (2 * STEP));
    const ideal = first.tick + Math.round(offset);
    if (!edge || edge.tick < ideal - FRAME) return false;
    const crossing = sameThumb(last, edge);
    const stop = ideal + FRAME;
    const latest = latestPress(first, last, beat, stop, crossing);
    if (edge.tick > latest) return false;
    const drift = edge.tick - first.tick - offset;
    low = Math.min(low, drift);
    high = Math.max(high, crossing ? 0 : drift);
    last = edge;
  }
  return beat === REHEARSAL_BEAT || high - low <= FRAME;
}

/** The lead-in must favor the alternate tempo. A starter also has to hit each of its four narrow windows. */
export function playedCount(
  tape: readonly FootPress[],
  from: number,
  slot: number | undefined,
  beginner: boolean,
  title: boolean,
) {
  const first = tape[from];
  if (!first || !slot) return;
  const beat = title ? REHEARSAL_BEAT : rollingBeat(first.beat);
  if (beat === first.beat) return;
  const last = tape.at(-2);
  const onset = last?.held ? tape.at(-3) : last;
  if (!onset) return;
  const heard = ((onset.tick - first.tick) * 2 * STEP) / slot;
  if (!closer(heard, first.beat, beat)) return;
  if (beginner && !starter(tape, from, first, beat)) return;
  return beat;
}
