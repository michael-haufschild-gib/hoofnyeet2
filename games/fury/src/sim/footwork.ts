import { rollingBeat } from './chart/music';
import { playedCount, REHEARSAL_BEAT } from './chart/count';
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

/** Chords take one slot, two overlapping presses and one thumb on each side. */
export interface FootFigure {
  readonly code: FootCode;
  readonly opening: Setup;
  readonly finish: Ending;
  readonly side: -1 | 1;
  readonly beginner: boolean;
  readonly notes: readonly { readonly key: Cue; readonly slot: number }[];
  readonly count: number;
}

/** Largest distance in simulation steps between overlapping downs of the same chord. */
export const CHORD_TICKS = 8;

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
    if (cell === '.') continue;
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
const SPAN_TICKS = 24;
const FINISH_TICKS = 16;

interface Aim {
  readonly key: Cue;
  readonly ideal: number;
  readonly earliest: number;
  readonly latest: number;
}

type Call = Aim & {
  readonly index: number;
  readonly kind: 'next' | 'wrong' | 'early' | 'late' | 'complete';
};

interface Pulse {
  readonly first: FootPress;
  readonly half: number;
  slot: number;
  onset: number;
  last: number;
  lo: number;
  hi: number;
}

function target(p: Pulse, key: Cue, slot: number): Aim {
  const ideal = p.first.tick + Math.round(slot * p.half);
  const allowance = key === 'S' ? FINISH_TICKS : 20;
  const rest =
    slot - p.slot > 1 ? p.onset + Math.ceil(1.25 * p.half) : p.last + 1;
  return {
    key,
    ideal,
    earliest: Math.max(rest, ideal - allowance, ideal + p.hi - SPAN_TICKS),
    latest: Math.min(ideal + allowance, ideal + p.lo + SPAN_TICKS),
  };
}

function grade(
  aim: Aim,
  edge: FootPress | undefined,
  now: number,
  index: number,
  held?: FootPad,
): Call | FootPress {
  if (!edge) return { ...aim, index, kind: now > aim.latest ? 'late' : 'next' };
  if (edge.duringShow || !aim.key.includes(edge.key) || edge.held !== held)
    return { ...aim, index, kind: 'wrong' };
  if (edge.tick < aim.earliest) return { ...aim, index, kind: 'early' };
  if (edge.tick > aim.latest) return { ...aim, index, kind: 'late' };
  return edge;
}

function otherPad(key: Cue, pressed: FootPad) {
  return key.charAt(key[0] === pressed ? 1 : 0);
}

function partner(key: Cue, edge: FootPress): Aim {
  return {
    key: word(otherPad(key, edge.key)),
    ideal: edge.tick,
    earliest: edge.tick,
    latest: edge.tick + CHORD_TICKS,
  };
}

function completion(aim: Aim, index: number, last: boolean): Call {
  return { ...aim, index, kind: last ? 'complete' : 'wrong' };
}

function initial(piece: FootFigure, now: number): Call {
  return {
    kind: 'next',
    key: piece.notes[0]?.key ?? 'L',
    index: 0,
    ideal: now,
    earliest: now,
    latest: now,
  };
}

function countIn(first: FootPress, beat = first.beat): Pulse {
  return {
    first,
    half: beat / (2 * STEP),
    slot: -1,
    onset: first.tick,
    last: first.tick - 1,
    lo: 0,
    hi: 0,
  };
}

// A partial read ends immediately before the suspected SP. Looking past
// that edge can mistake the player's own POWER for an extra command.
function heard(tape: readonly FootPress[], at: number, until: number) {
  return at < until ? tape[at] : undefined;
}

/** Grade the printed rhythm, or the lead-in to a protected pair. */
export function judgeFootwork(
  piece: FootFigure,
  tape: readonly FootPress[],
  now = 0,
  from = 0,
  tempo?: number,
  endAt = tape.length,
): Call {
  const first = tape[from];
  if (!first) return initial(piece, now);
  const pulse = countIn(first, tempo);
  let offset = from;
  for (const { key, slot } of piece.notes) {
    const aim = target(pulse, key, slot);
    const edge = grade(aim, heard(tape, offset, endAt), now, offset - from);
    if ('kind' in edge) return edge;
    if (key === 'S')
      return completion(aim, offset - from, offset + 1 === endAt);
    pulse.slot = slot;
    pulse.onset = edge.tick;
    pulse.lo = Math.min(pulse.lo, edge.tick - aim.ideal);
    pulse.hi = Math.max(pulse.hi, edge.tick - aim.ideal);
    const end =
      key.length === 2
        ? grade(
            partner(key, edge),
            heard(tape, offset + 1, endAt),
            now,
            offset + 1 - from,
            edge.key,
          )
        : edge;
    if ('kind' in end) return end;
    pulse.last = end.tick;
    offset += key.length;
  }
  throw new Error('Missing S in footwork');
}

// The first down fixes the song even if the boss cue lands halfway through.
function alternate(
  piece: FootFigure,
  tape: readonly FootPress[],
  from: number,
  title: boolean,
) {
  const beat = playedCount(
    tape,
    from,
    piece.notes.at(-2)?.slot,
    piece.beginner,
    title,
  );
  return (
    beat !== undefined &&
    judgeFootwork(piece, tape, 0, from, beat).kind === 'complete'
  );
}

function performs(piece: FootFigure, tape: readonly FootPress[], from: number) {
  const first = tape[from];
  if (!first || first.held || !piece.notes[0]?.key.includes(first.key))
    return false;
  const call = judgeFootwork(piece, tape, 0, from);
  if (call.kind === 'complete') return true;
  if (call.kind !== 'early' && call.kind !== 'late') return false;
  return (
    alternate(piece, tape, from, true) || alternate(piece, tape, from, false)
  );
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
  tape.push(edge);
  if (tape.length > LONGEST) tape.shift();
  if (edge.key !== 'S' || edge.held || !hasPower(tape)) return;
  for (const piece of FOOTWORK) {
    const start = tape.length - piece.count;
    if (start >= 0 && performs(piece, tape, start)) return piece;
  }
  return undefined;
}

const PAIRS = FOOTWORK.flatMap((piece) =>
  piece.notes.flatMap(({ key, slot }, i) =>
    key === 'SP'
      ? [
          {
            piece,
            before: piece.notes.slice(0, i),
            slot,
            priorPair: piece.notes
              .slice(0, i)
              .some((next) => next.key === 'SP'),
            another: piece.notes.slice(i + 1).some((next) => next.key === 'SP'),
          },
        ]
      : [],
  ),
);

// An intended SP can split into two taps on a slow screen. Its keys
// still identify the attempt, but a split pair can never earn a move.
function playedSetup(
  pair: (typeof PAIRS)[number],
  tape: readonly FootPress[],
  end: number,
  tick = tape[end]?.tick,
) {
  let j = end;
  for (let i = pair.before.length - 1; i >= 0; i--) {
    const key = pair.before[i]?.key;
    const down = tape[--j];
    if (!down || !key?.includes(down.key)) return false;
    if (key.length === 2 && tape[--j]?.key !== otherPad(key, down.key))
      return false;
  }
  return tick !== undefined && inPairWindow(pair, tape, end, j, tick);
}

function inPairWindow(
  pair: (typeof PAIRS)[number],
  tape: readonly FootPress[],
  end: number,
  from: number,
  tick: number,
) {
  const first = tape[from];
  if (!first) return false;
  const offset = tick - first.tick;
  const half = pair.slot / (2 * STEP);
  const near = SPAN_TICKS + CHORD_TICKS;
  if (Math.abs(offset - Math.round(half * first.beat)) <= near) return true;
  if (Math.abs(offset - Math.round(half * REHEARSAL_BEAT)) <= near) return true;
  const beat = rollingBeat(first.beat);
  if (beat === first.beat || Math.abs(offset - Math.round(half * beat)) > near)
    return false;
  // An earlier split prevents a clean performance. POWER first in the
  // next pair still identifies the attempt and protects the gold.
  if (pair.priorPair && tape[end]?.key === 'P') return true;
  const call = judgeFootwork(pair.piece, tape, 0, from, beat, end);
  return (
    call.kind === 'next' &&
    call.key === 'SP' &&
    call.index === end - from &&
    tick >= call.earliest - CHORD_TICKS &&
    tick <= call.latest + CHORD_TICKS
  );
}

/** Preserve the ordinary bank through an intermediate SP, even on a failed roll. */
export function intermediateSpecial(
  tape: readonly FootPress[],
  protectedByPower: boolean,
) {
  const prior = tape.at(-2);
  const current = tape.at(-1);
  if (!current) return false;
  const firstPower =
    prior?.key === 'P' && current.tick - prior.tick <= SPAN_TICKS;
  const end = tape.length - 1;
  for (const pair of PAIRS) {
    if (firstPower && playedSetup(pair, tape, end - 1)) return true;
    // An already protected S can retire the phrase unless another SP still needs its setup.
    if ((!protectedByPower || pair.another) && playedSetup(pair, tape, end))
      return true;
  }
  return false;
}

// Even the longest stretch from POWER to the finish fits inside two slow beats plus grace.
const INTENT_TICKS = Math.round(1.4 / STEP);

// A slow SP can keep the setup after its first POWER falls out of the grace period.
function pendingPair(tape: readonly FootPress[], tick: number) {
  for (const pair of PAIRS)
    if (playedSetup(pair, tape, tape.length, tick)) return true;
  return false;
}

/** The stamped edge already checked SP. A preview must also account for the oldest tap rolling off. */
export function powerHolds(
  tape: readonly FootPress[] | undefined,
  tick: number,
  preview = false,
) {
  if (!tape) return false;
  const first = preview && tape.length === LONGEST ? 1 : 0;
  let attempted = false;
  for (let i = first; i < tape.length; i++) {
    const edge = tape[i];
    if (edge?.key !== 'P') continue;
    if (tick - edge.tick <= INTENT_TICKS) return true;
    attempted = true;
  }
  return preview && attempted && pendingPair(tape, tick);
}
