import { STEP } from './tuning';
import {
  FOOT_STARTS,
  FOOT_ENDS,
  FOOT_SCORES,
  type FootPress,
  type FootCode,
  type FootPad,
} from './types/footwork';

export type { FootPress, FootCode, FootPad } from './types/footwork';

type Cue = FootPad | 'LR' | 'RP' | 'SP';
type Setup = (typeof FOOT_STARTS)[number];
type Ending = (typeof FOOT_ENDS)[number];

/** Chords take one slot, two near-simultaneous presses and one thumb on each side. */
export interface FootFigure {
  readonly code: FootCode;
  readonly opening: Setup;
  readonly finish: Ending;
  readonly side: -1 | 1;
  readonly beginner: boolean;
  readonly notes: readonly { readonly key: Cue; readonly slot: number }[];
  readonly count: number;
}

/** Maximum time from each press to the next, on every device. */
export const PRESS_MS = 350;
/** Either thumb may land first and may already have lifted. */
export const CHORD_MS = 33;
/** The device checks milliseconds before the Runner rounds each edge to a tick. */
export const CHORD_TICKS = Math.ceil(CHORD_MS / (STEP * 1000));
const PRESS_TICKS = Math.round(PRESS_MS / (STEP * 1000));

function word(key: string): Cue {
  if (
    key === 'L' ||
    key === 'R' ||
    key === 'P' ||
    key === 'S' ||
    key === 'LR' ||
    key === 'RP' ||
    key === 'SP'
  )
    return key;
  throw new Error('Invalid footwork');
}

function figure(opening: Setup, finish: Ending): FootFigure {
  const notes: { key: Cue; slot: number }[] = [];
  const code: FootCode = `${opening}.${finish}`;
  let count = 0;
  let side: -1 | 1 | undefined;
  for (const [slot, cell] of FOOT_SCORES[code].split(' ').entries()) {
    const key = word(cell);
    notes.push({ key, slot });
    count += key.length;
    if (key.includes('L')) side ??= -1;
    if (key.includes('R')) side ??= 1;
  }
  const beginner = code === 'LLRR.LL' || code === 'LLRR.RR';
  return { code, opening, finish, beginner, side: side ?? -1, notes, count };
}

/** The same physical phrases, timing and sides for stage and rehearsal. */
export const FOOTWORK: readonly FootFigure[] = FOOT_STARTS.flatMap((start) =>
  FOOT_ENDS.map((end) => figure(start, end)),
);

const LONGEST = Math.max(...FOOTWORK.map((m) => m.count));
interface Call {
  readonly key: Cue;
  readonly index: number;
  readonly latest: number;
  readonly kind: 'next' | 'wrong' | 'late' | 'complete';
}

function otherPad(key: Cue, pressed: FootPad) {
  return key.charAt(key[0] === pressed ? 1 : 0);
}

function readPress(
  key: Cue,
  edge: FootPress | undefined,
  index: number,
  last: number,
  now: number,
  held?: FootPad,
): Call | FootPress {
  const latest = last + (held ? CHORD_TICKS : PRESS_TICKS);
  if (!edge)
    return { key, index, latest, kind: now > latest ? 'late' : 'next' };
  if (edge.tick > latest) return { key, index, latest, kind: 'late' };
  if (
    edge.tick < last ||
    edge.duringShow ||
    !key.includes(edge.key) ||
    edge.held !== held
  )
    return { key, index, latest, kind: 'wrong' };
  return edge;
}

function finish(index: number, last: number, remaining: number): Call {
  return {
    key: 'S',
    index,
    latest: last + PRESS_TICKS,
    kind: index + 1 === remaining ? 'complete' : 'wrong',
  };
}

/** The first down starts anywhere. Each accepted edge opens its own full window. */
export function judgeFootwork(
  piece: FootFigure,
  tape: readonly FootPress[],
  now = 0,
  from = 0,
): Call {
  let index = 0;
  let last = tape[from]?.tick ?? now;
  for (const { key } of piece.notes) {
    const edge = readPress(key, tape[from + index], index, last, now);
    if ('kind' in edge) return edge;
    if (key === 'S') return finish(index, last, tape.length - from);
    last = edge.tick;
    index++;
    if (key.length === 1) continue;
    const other = word(otherPad(key, edge.key));
    const partner = readPress(
      other,
      tape[from + index],
      index,
      last,
      now,
      edge.key,
    );
    if ('kind' in partner) return partner;
    last = partner.tick;
    index++;
  }
  throw new Error('Missing S in footwork');
}

function performs(piece: FootFigure, tape: readonly FootPress[], from: number) {
  const first = tape[from];
  if (!first || first.held || !piece.notes[0]?.key.includes(first.key))
    return false;
  return judgeFootwork(piece, tape, 0, from).kind === 'complete';
}

/** Every command needs POWER. Plain kicks and gold can skip all fifty scores. @hot */
function hasPower(tape: readonly FootPress[]) {
  for (let i = tape.length - 2; i >= 0; i--)
    if (tape[i]?.key === 'P') return true;
  return false;
}

/** A lone S can complete a phrase. S may also be the first press of a later SP. */
export function stampFootwork(
  tape: FootPress[],
  edge: FootPress,
): FootFigure | undefined {
  const previous = tape.at(-1);
  if (previous && edge.tick - previous.tick > PRESS_TICKS) tape.length = 0;
  tape.push(edge);
  if (tape.length > LONGEST) tape.shift();
  if (edge.key !== 'S' || edge.held || !hasPower(tape)) return;
  for (const piece of FOOTWORK) {
    const start = tape.length - piece.count;
    if (start >= 0 && performs(piece, tape, start)) return piece;
  }
  return undefined;
}

// Even when the thumbs miss a pair, its SPECIAL is part of the attempt.
// Match the lead-in by button order so the final S cannot spend gold by accident.
const PAIRS = FOOTWORK.flatMap((piece) =>
  piece.notes.flatMap(({ key }, index) =>
    key === 'SP' ? [piece.notes.slice(0, index)] : [],
  ),
);

function playedSetup(
  before: FootFigure['notes'],
  tape: readonly FootPress[],
  end: number,
) {
  let j = end;
  for (let i = before.length - 1; i >= 0; i--) {
    const key = before[i]?.key;
    const down = tape[--j];
    if (!down || !key?.includes(down.key)) return false;
    if (key.length === 2 && tape[--j]?.key !== otherPad(key, down.key))
      return false;
  }
  return true;
}

/** Keep the lead-in to an intermediate pair for either thumb order. */
export function intermediateSpecial(tape: readonly FootPress[]) {
  const end = tape.length - 1;
  const powerFirst = tape[end - 1]?.key === 'P';
  for (const before of PAIRS) {
    if (playedSetup(before, tape, end)) return true;
    if (powerFirst && playedSetup(before, tape, end - 1)) return true;
  }
  return false;
}

/** A fresh SPECIAL is free after a gap. Preview drops the oldest press as a real tap would. */
export function powerHolds(
  tape: readonly FootPress[] | undefined,
  tick: number,
  preview = false,
) {
  const last = tape?.at(-1);
  if (!tape || !last || tick - last.tick > PRESS_TICKS) return false;
  const first = preview && tape.length === LONGEST ? 1 : 0;
  for (let i = first; i < tape.length; i++)
    if (tape[i]?.key === 'P') return true;
  return false;
}
