import assert from 'node:assert/strict';
import type { FuryState } from '../../src/sim/types/types';
import { playButtons } from '../combat/entrants';
import {
  FOOTWORK,
  stampFootwork,
  type FootPad,
  type FootPress,
  type FootFigure,
} from '../../src/sim/footwork';

/** Find the requested live command or fail the test. */
export function footFigure(code: FootFigure['code']) {
  const piece = FOOTWORK.find((p) => p.code === code);
  if (!piece) assert.fail('Missing command ' + code);
  return piece;
}
function button(key: string | undefined): FootPad {
  if (key === 'L' || key === 'R' || key === 'P' || key === 'S') return key;
  assert.fail('Unsupported physical button');
}
/** Every physical pair order, four ticks within a pair and a chosen gap between boxes. */
export function fingerings(piece: FootFigure, gap = 20) {
  let rows: FootPress[][] = [[]];
  for (const { key, slot } of piece.notes) {
    const first = button(key[0]);
    const tick = slot * gap;
    const a = { key: first, tick };
    if (key.length === 1) {
      for (const line of rows) line.push(a);
      continue;
    }
    const last = button(key[1]);
    const b = { ...a, key: last };
    rows = rows.flatMap((line) => [
      [...line, a, { ...b, held: first, tick: tick + 4 }],
      [...line, b, { ...a, held: last, tick: tick + 4 }],
    ]);
  }
  return rows;
}
/** The first printed finger order, including each held second tap. */
export function firstFingering(code: FootFigure['code'], gap = 20) {
  const line = fingerings(footFigure(code), gap)[0];
  if (!line) assert.fail('Missing input');
  return line;
}
/** Feed each physical input to combat and return the final match. */
export function stampPhrase(line: FootPress[]) {
  const tape: FootPress[] = [];
  let move;
  for (const edge of line) move = stampFootwork(tape, edge);
  return move;
}

/** Even a fingertip tap stays provisional through the four-tick pair window. */
export function settledTap(s: FuryState) {
  for (let i = 0; i < 4; i++) {
    const events = i ? playButtons(s) : playButtons(s, 'sDown', 'sUp');
    assert.deepEqual(
      events.filter(
        (e) =>
          e.type === 'switchTricks' ||
          (e.type === 'special' && e.stage === 'fire'),
      ),
      [],
    );
  }
  return playButtons(s);
}
