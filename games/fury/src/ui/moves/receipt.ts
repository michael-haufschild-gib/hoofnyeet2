import { FACTORY_KEYS, type KeyLayout } from '../../save/keyboard';
import { CHORD_MS, type FootFigure } from '../../sim/footwork';
import {
  MOVE_CALLS,
  moveStrip,
  practicePrompt,
  type PracticeTurn,
} from './rehearsal';

type Strip = ReturnType<typeof moveStrip>;
type Box = Strip[number];
type Take = Extract<PracticeTurn, { mode: 'play' | 'solo' }>;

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
