import assert from 'node:assert/strict';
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
/** Every held-button order, at one slot per twenty ticks. */
export function fingerings(piece: FootFigure) {
  let rows: FootPress[][] = [[]];
  for (const { key, slot } of piece.notes) {
    const first = button(key[0]);
    const tick = slot * 20;
    const a = { key: first, tick, beat: 1 / 3 };
    if (key.length === 1) {
      for (const line of rows) line.push(a);
      continue;
    }
    const last = button(key[1]);
    const b = { ...a, key: last };
    rows = rows.flatMap((line) => [
      [...line, a, { ...b, held: first, tick: tick + 5 }],
      [...line, b, { ...a, held: last, tick: tick + 5 }],
    ]);
  }
  return rows;
}
/** The first printed finger order, including each held second tap. */
export function firstFingering(code: FootFigure['code']) {
  const line = fingerings(footFigure(code))[0];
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
