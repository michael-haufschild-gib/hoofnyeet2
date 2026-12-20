import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FOOTWORK,
  judgeFootwork,
  stampFootwork,
  type FootPress,
} from '../../src/sim/footwork';
import {
  stampPhrase,
  fingerings,
  firstFingering,
  footFigure,
} from './fingering';
import { advanceQuietly, commandArena, playButtons } from '../combat/entrants';

void test('a one-tick delay on the second hoof cancels the live command even when every later tap lands on the song', () => {
  for (const gap of [24, 25]) {
    const s = commandArena();
    playButtons(s, 'L');
    advanceQuietly(s, gap);
    playButtons(s, 'L');
    advanceQuietly(s, 40);
    playButtons(s, 'P');
    advanceQuietly(s, 60);
    playButtons(s, 'S');
    assert.equal(
      s.meter.special?.footwork?.code,
      gap === 24 ? 'LLRR.LL' : undefined,
    );
    assert.equal(s.tally.lastSpecial, undefined);
  }
});

function atLimits(row: FootPress[]) {
  let tick = 10_000;
  return row.map((press) => {
    tick += press.held ? 4 : 24;
    return { ...press, tick };
  });
}

void test('all 298 orders accept simultaneous inputs or the full rolling allowance after every down', () => {
  let orders = 0;
  for (const figure of FOOTWORK) {
    for (const row of fingerings(figure)) {
      const simultaneous = row.map((edge) => ({ ...edge, tick: 5 }));
      for (const tape of [simultaneous, atLimits(row)]) {
        assert.equal(judgeFootwork(figure, tape).kind, 'complete', figure.code);
        assert.equal(stampPhrase(tape), figure);
      }
      orders++;
    }
  }
  assert.equal(orders, 298);
});

void test('one expired gap at any down rejects that order even when every other edge is legal', () => {
  for (const figure of FOOTWORK) {
    for (const row of fingerings(figure)) {
      const full = atLimits(row);
      for (let i = 1; i < full.length; i++) {
        const shifted = full.map((p, j) =>
          j < i ? p : { ...p, tick: p.tick + 1 },
        );
        const result = judgeFootwork(figure, shifted);
        assert.equal(result.kind, 'late', figure.code);
        assert.equal(result.index, i);
        assert.equal(stampPhrase(shifted), undefined);
      }
    }
  }
});

void test('the second down of a pair starts a full new window for the next button', () => {
  const piece = footFigure('LLRR.LLR');
  const tape = atLimits(firstFingering(piece.code));
  const end = tape.pop() ?? assert.fail('Missing finish');
  const pair = tape.at(-1) ?? assert.fail('Missing partner');
  assert.equal(pair.tick - (tape.at(-2)?.tick ?? 0), 4);
  assert.equal(end.tick - pair.tick, 24);
  const next = judgeFootwork(piece, tape, end.tick);
  assert.equal(next.kind, 'next');
  assert.equal(next.key, 'S');
  assert.equal(next.latest, end.tick);
  assert.equal(judgeFootwork(piece, tape, end.tick + 1).kind, 'late');
  assert.equal(stampFootwork(tape, end), piece);
});

void test('the first down after a timeout belongs to the new phrase even when the old phrase wanted that key', () => {
  for (const code of ['LLRR.LL', 'LLRR.RR'] as const) {
    const row = firstFingering(code);
    const first = row[0] ?? assert.fail('Missing opener');
    const tape: FootPress[] = [{ ...first, tick: 1 }];
    for (const p of row.slice(0, -1)) {
      const edge = { ...p, tick: 26 + p.tick };
      assert.equal(stampFootwork(tape, edge), undefined);
    }
    assert.equal(stampFootwork(tape, { key: 'S', tick: 90 })?.code, code);
  }
});
