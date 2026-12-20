import { FACTORY_KEYS, type KeyLayout } from '../../save/keyboard';
import { CHORD_TICKS, type FootFigure } from '../../sim/footwork';
import {
  MOVE_CALLS,
  moveStrip,
  practicePrompt,
  type PracticeTurn,
} from './rehearsal';

type Strip = ReturnType<typeof moveStrip>;
type Box = Strip[number];
type Take = Extract<PracticeTurn, { mode: 'play' | 'solo' }>;

function count(box: Box, n: number) {
  const tap = box.key.length === 2 ? 'Pair' : MOVE_CALLS[box.key].name;
  return tap + ' on ' + n + '.';
}

function firstRest(strip: Strip) {
  const rest = strip.findIndex((box) => box.key === '-');
  const before = strip[rest - 1];
  const after = strip[rest + 1];
  if (!before || !after) return 'One box at a time. Tap pairs together.';
  return (
    count(before, rest) +
    ' Lift for ' +
    (rest + 1) +
    '. ' +
    count(after, rest + 2)
  );
}

// Either thumb can arrive first. Holding it longer helps only within the pair window.
function splitPair(take: Take, box: Box, n: number) {
  const { call, tape } = take;
  const first = tape[box.first];
  const second = tape[call.index];
  if (!first || second?.held || second?.key !== call.key) return;
  if (second.tick - first.tick > CHORD_TICKS) return;
  return (
    'Box ' +
    n +
    ' · Hold ' +
    MOVE_CALLS[first.key].name +
    ' until ' +
    MOVE_CALLS[second.key].name +
    ' lands.'
  );
}

function changePad(before: Box, box: Box, n: number) {
  const pad = MOVE_CALLS[before.key].pads;
  if (pad.length !== 1) return;
  const from = pad[0];
  const other = { L: 'P', P: 'L', R: 'S', S: 'R' } as const;
  if (!box.key.includes(other[from])) return;
  const lift = 'Box ' + n + ' late. Lift ' + MOVE_CALLS[from].name;
  return box.key.length === 2
    ? lift + ', then tap both.'
    : lift + ' for ' + MOVE_CALLS[box.key].name + '.';
}

function touchMiss(strip: Strip, take: Take) {
  const { kind, index } = take.call;
  const at = strip.findIndex((box) => index < box.end);
  const box = strip[at];
  if (!box) return;
  const n = at + 1;
  if (index > box.first)
    return kind === 'wrong' ? splitPair(take, box, n) : undefined;
  const before = strip[at - 1];
  if (!before) return;
  if (kind === 'late') return changePad(before, box, n);
  if (kind !== 'early' || before.key !== '-') return;
  const next = box.key.length === 2 ? 'tap both' : MOVE_CALLS[box.key].name;
  return 'Box ' + n + ' early. Rest on ' + at + ', then ' + next + '.';
}

/** A single line of coaching for the printed score and its rehearsal. */
export function moveReceipt(
  figure: FootFigure,
  round: PracticeTurn,
  labels: KeyLayout | 'touch',
  intro?: string,
  strip: Strip = moveStrip(figure),
  stageBeat?: number,
) {
  if (round.mode === 'ready') {
    if (intro) return intro;
    if (labels === 'touch') return firstRest(strip);
    if (labels !== FACTORY_KEYS)
      return 'Follow your keys. Tap stacked pairs together.';
  }
  if (labels === 'touch' && round.mode === 'play' && round.call.kind !== 'next')
    return touchMiss(strip, round) ?? practicePrompt(figure, round, stageBeat);
  return practicePrompt(figure, round, stageBeat);
}
