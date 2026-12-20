import { FACTORY_KEYS, type KeyLayout } from '../../save/keyboard';
import {
  CHORD_MS,
  PRESS_MS,
  type FootCode,
  type FootFigure,
} from '../../sim/footwork';
import {
  MOVE_CALLS,
  moveStrip,
  practicePrompt,
  type PracticeTurn,
} from './rehearsal';

type Strip = ReturnType<typeof moveStrip>;
type Box = Strip[number];
type Take = Extract<PracticeTurn, { mode: 'play' | 'solo' }>;

/** Short technique hints belong to the chosen book page, never a prescribed route. */
export const BOOK_HINTS: Partial<Record<FootCode, string>> = {
  'LLRR.LL': 'HOOF twice. POWER, then SPECIAL.',
  'LLRR.RR': 'YEET twice. The bench hits left.',
  'LRRL.RR': 'POWER on 5. YEET, then SPECIAL.',
  'LLRR.LRL': 'Box 5 · HOOF + YEET together.',
  'LLRR.LLR': 'POWER + SPECIAL. Lift both. SPECIAL.',
  'LRRL.LRL': 'Pair on 4. POWER on 5.',
};

function litBox(figure: FootFigure, round: PracticeTurn) {
  if (round.mode === 'solo') return figure.notes.length - 1;
  return round.mode === 'play' && round.call.kind === 'next' ? round.slot : 0;
}

/** The first playable box stays lit after a verdict. Only an unfinished pair needs a single partner. */
export function drillCue(figure: FootFigure, round: PracticeTurn) {
  const playing = round.mode === 'play';
  const slot = litBox(figure, round);
  const key = figure.notes[slot]?.key;
  if (!key) throw new Error('Missing practice step');
  const name = MOVE_CALLS[key].name;
  if (playing && round.call.kind === 'complete')
    return { slot, key, prompt: 'Nailed it!' };
  if (playing && round.call.kind !== 'next')
    return { slot, key, prompt: 'Start with ' + name };
  const again = figure.notes[slot - 1]?.key === key;
  return {
    slot,
    key: playing ? round.call.key : key,
    prompt: 'Tap ' + name + (again ? ' again' : ''),
  };
}

/** A stable cue during a run. Show a single correction between attempts. */
export function drillAdvice(
  figure: FootFigure,
  round: PracticeTurn,
  labels: KeyLayout | 'touch',
) {
  if (round.mode === 'play') {
    if (round.call.kind === 'complete') {
      const first = figure.notes[0];
      if (!first) throw new Error('Missing opener');
      return 'Tap ' + MOVE_CALLS[first.key].name + ' to go again';
    }
    if (round.call.kind !== 'next') return moveReceipt(figure, round, labels);
  }
  const pairs = figure.notes.some((box) => box.key.length > 1);
  return (
    PRESS_MS +
    ' ms to next tap' +
    (pairs ? ' · Pairs within ' + CHORD_MS + ' ms' : '')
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
    return 'Box ' + n + ' · Press both within ' + CHORD_MS + ' ms.';
  const before = strip[at - 1];
  return before && kind === 'late' ? changePad(before, box, n) : undefined;
}

/** A single line of coaching for the printed score and its rehearsal. */
export function moveReceipt(
  figure: FootFigure,
  round: PracticeTurn,
  labels: KeyLayout | 'touch',
  intro?: string,
  strip: Strip = moveStrip(figure),
) {
  if (round.mode === 'ready') {
    if (intro) return intro;
    if (labels === 'touch') return 'One box at a time. Tap pairs together.';
    if (labels !== FACTORY_KEYS)
      return 'Follow your keys. Tap stacked pairs together.';
  }
  if (labels === 'touch' && round.mode === 'play' && round.call.kind !== 'next')
    return touchMiss(strip, round) ?? practicePrompt(figure, round);
  return practicePrompt(figure, round);
}
