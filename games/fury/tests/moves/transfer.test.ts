import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { FOOTWORK_BILL } from '../../src/content/footwork';
import {
  FOOTWORK,
  type FootFigure,
  type FootPress,
} from '../../src/sim/footwork';
import {
  advancePractice,
  earnedSide,
  moveStrip,
  PracticeFingers,
  practicePress,
  practicePrompt,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';
import { fingerings, footFigure, stampPhrase } from '../rhythm/fingering';

function rehearse(figure: FootFigure, row: FootPress[]) {
  const hands = new PracticeFingers();
  let turn: PracticeTurn = { mode: 'ready' };
  const tape: FootPress[] = [];
  let ms = 400;
  const gaps = [200, 55, 166, 42, 79, 191];
  for (const [i, press] of row.entries()) {
    ms += press.held ? 33 : (gaps[i % gaps.length] ?? 200);
    const edge = hands.down(i, press.key, ms) ?? assert.fail('Missing down');
    assert.equal(edge.held, press.held, figure.code);
    tape.push(edge);
    turn = practicePress(figure, turn, edge);
    hands.up(i);
  }
  const final = tape.at(-1) ?? assert.fail('Missing finish');
  assert.equal(turn.mode, 'solo', figure.code);
  const pending = advancePractice(figure, turn, final.tick + 3);
  assert.equal(earnedSide(figure, pending), null);
  const done = advancePractice(figure, pending, final.tick + 4);
  assert.equal(earnedSide(figure, done), figure.side, figure.code);
  const input = structuredClone(tape);
  const prompt = practicePrompt(figure, done);
  assert.deepEqual(tape, input);
  return { tape, prompt };
}

void test('every printed box corresponds to a down or a pair without silent slots', () => {
  for (const figure of FOOTWORK) {
    const boxes = moveStrip(figure);
    assert.deepEqual(
      boxes.map((b) => b.key),
      figure.notes.map((n) => n.key),
    );
    let at = 0;
    for (const box of boxes) {
      assert.equal(box.first, at);
      at += box.key.length;
      assert.equal(box.end, at);
    }
    assert.equal(at, figure.count);
  }
});

void test('all 298 physical orders transfer directly from irregular practice to battle even after releasing each first finger', () => {
  let orders = 0;
  for (const figure of FOOTWORK) {
    for (const row of fingerings(figure)) {
      const { tape, prompt } = rehearse(figure, row);
      assert.equal(stampPhrase(tape), figure);
      assert.equal(prompt, 'Nailed it!');
      orders++;
    }
  }
  assert.equal(orders, 298);
});

void test('the same 200 ms deadline follows every down even on a long-lived page', () => {
  const figure = footFigure('LLRR.RR');
  for (const epoch of [1000, 50_000_000]) {
    const fingers = new PracticeFingers();
    let turn: PracticeTurn = { mode: 'ready' };
    for (const [i, key] of (['R', 'R', 'P'] as const).entries()) {
      const edge = fingers.down(i, key, epoch + i * 200);
      if (!edge) assert.fail('Missing action');
      fingers.up(i);
      turn = practicePress(figure, turn, edge);
      const last = advancePractice(figure, turn, edge.tick + 24);
      const late = advancePractice(figure, turn, edge.tick + 25);
      assert.equal(last.mode === 'play' && last.call.kind, 'next');
      assert.equal(late.mode === 'play' && late.call.kind, 'late');
      assert.equal(earnedSide(figure, late), null);
    }
  }
});

void test('a released first finger can make a pair in either order up to 33 ms but separate taps never forge one', () => {
  for (const [first, second] of [
    ['L', 'R'],
    ['R', 'L'],
    ['P', 'R'],
    ['R', 'P'],
    ['P', 'S'],
    ['S', 'P'],
  ] as const) {
    for (const gap of [0, 1, 33, 33.01, 34]) {
      const hands = new PracticeFingers();
      const edge = hands.down(1, first, 1000);
      assert.equal(edge?.key, first);
      hands.up(1);
      const next = hands.down(2, second, 1000 + gap);
      if (!next) assert.fail('Missing second edge');
      assert.equal(next.held, gap <= 33 ? first : undefined);
    }
  }
});

void test('the printed move list names every move with its actual phone buttons and tap count', () => {
  const file = new URL('../../../../docs/fury-moves.md', import.meta.url);
  const printed = readFileSync(file, 'utf8')
    .split('\n')
    .filter((row) => /^\| \d+ \| [^|]+ \| `[HYPS+ ]+` \|/.test(row));
  const expected = FOOTWORK.map((move, i) => {
    const keys = move.notes.map(({ key }) =>
      key.replace('L', 'H').replace('R', 'Y').split('').join('+'),
    );
    return [
      String(i + 1),
      FOOTWORK_BILL[move.code].name,
      '`' + keys.join(' ') + '`',
      String(move.count),
    ];
  });
  assert.equal(printed.length, 50);
  assert.deepEqual(
    printed.map((row) =>
      row
        .split('|')
        .slice(1, 5)
        .map((col) => col.trim()),
    ),
    expected,
  );
});
