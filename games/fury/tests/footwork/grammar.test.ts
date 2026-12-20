import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FOOTWORK,
  CHORD_TICKS,
  CHORD_MS,
  PRESS_MS,
  judgeFootwork,
  stampFootwork,
  type FootPress,
} from '../../src/sim/footwork';

import {
  footFigure,
  stampPhrase,
  fingerings,
  firstFingering,
} from '../rhythm/fingering';

const starter = footFigure('LLRR.LL');
const boot = footFigure('LLRR.LLR');
const sample = firstFingering('LRRL.RR');

void test('the rolling press and short pair windows match the advertised controls', () => {
  assert.deepEqual([PRESS_MS, CHORD_MS, CHORD_TICKS], [200, 33, 4]);
});

void test('each of fifty recipes and 298 chord-order variants includes no smaller recipe regardless of input spacing', () => {
  const seen: string[] = [];
  assert.equal(FOOTWORK.length, 50);
  for (const piece of FOOTWORK) {
    for (const row of fingerings(piece)) {
      const keys = row.map((e) => e.key).join('');
      assert.equal(keys.length, piece.count);
      assert.equal(
        seen.find((s) => s.includes(keys) || keys.includes(s)),
        undefined,
        keys,
      );
      seen.push(keys);
      assert.equal(stampPhrase(row), piece, keys);
      assert.equal(judgeFootwork(piece, row).kind, 'complete', keys);
    }
  }
  assert.equal(seen.length, 298);
  assert.deepEqual(
    FOOTWORK.filter((p) => p.beginner).map((p) => p.code),
    ['LLRR.LL', 'LLRR.RR'],
  );
  assert.deepEqual(
    FOOTWORK.filter((p) => p.count === 14).map((p) => p.code),
    ['LRXLL.RX', 'LRXRR.RX'],
  );
});

void test('every move uses consecutive printed boxes with only two four-down starters', () => {
  for (const piece of FOOTWORK) {
    const row = piece.notes.map((n) => n.key);
    assert.deepEqual(
      piece.notes.map((n) => n.slot),
      row.map((_, index) => index),
    );
    assert.deepEqual(
      row.filter((k) => k === 'S'),
      ['S'],
    );
    assert.equal(row.at(-1), 'S');
    assert.ok(row.some((k) => k === 'P' || k === 'RP'));
    for (const key of row)
      assert.ok(['L', 'R', 'P', 'LR', 'RP', 'SP', 'S'].includes(key));
    if (piece.beginner) {
      assert.equal(piece.count, 4);
      continue;
    }
    assert.ok(piece.count >= 7 && piece.count <= 14);
  }
  assert.deepEqual(
    boot.notes.map((n) => n.key),
    ['L', 'L', 'P', 'R', 'P', 'R', 'SP', 'S'],
  );
});

void test('every paired word requires a paired second down in either order within four ticks and marks the absent partner for practice', () => {
  for (const row of fingerings(boot)) {
    const first = row[6],
      last = row[7];
    if (!first || !last) assert.fail('Missing chord');
    const partial = row.slice(0, 7);
    const missing = judgeFootwork(boot, partial, first.tick + 4);
    assert.equal(missing.kind, 'next');
    assert.equal(missing.index, 7);
    assert.equal(missing.key, last.key);
    assert.equal(missing.latest, first.tick + 4);
    assert.equal(judgeFootwork(boot, partial, first.tick + 5).kind, 'late');
    const unheld = { key: last.key, tick: last.tick };
    assert.equal(stampPhrase([...partial, unheld, ...row.slice(8)]), undefined);
    for (const gap of [0, 1, CHORD_TICKS, 5]) {
      const line: FootPress[] = [
        ...partial,
        { ...last, tick: first.tick + gap },
        ...row.slice(8),
      ];
      assert.equal(stampPhrase(line), gap === 5 ? undefined : boot);
      assert.equal(
        judgeFootwork(boot, line).kind,
        gap === 5 ? 'late' : 'complete',
      );
    }
  }
});

void test('the same consecutive keys can finish together or twenty-four ticks apart, never twenty-five', () => {
  const prior = sample.at(-2);
  const end = sample.at(-1);
  if (!end || !prior) assert.fail('Missing S');
  for (const gap of [0, 1, 24, 25]) {
    const row: FootPress[] = [
      ...sample.slice(0, -1),
      { ...end, tick: prior.tick + gap },
    ];
    const piece = footFigure('LRRL.RR');
    assert.equal(
      judgeFootwork(piece, row).kind,
      gap === 25 ? 'late' : 'complete',
    );
    assert.equal(stampPhrase(row), gap === 25 ? undefined : piece);
  }
});

void test('a wrong or duplicated button spoils the phrase and the next clean attempt still works', () => {
  const piece = footFigure('LRRL.RR');
  const wrong = sample.map(
    (p, i): FootPress => (i === 4 ? { ...p, key: 'R' } : p),
  );
  assert.equal(judgeFootwork(piece, wrong).kind, 'wrong');
  const double = sample.flatMap((p, i) => (i === 4 ? [p, p] : [p]));
  assert.equal(stampPhrase(double), undefined);
  assert.equal(
    stampPhrase([
      ...double,
      ...sample.map((p) => ({ ...p, tick: p.tick + 220 })),
    ]),
    piece,
  );
});

void test('a queued hold never adds a down, a repeated S cannot earn twice and cancellation discards the partial score', () => {
  const tape: FootPress[] = [];
  const first = firstFingering(starter.code);
  const last = first.at(-1);
  if (!last) assert.fail('Missing S');
  for (const edge of first.slice(0, 2)) stampFootwork(tape, edge);
  assert.equal(judgeFootwork(starter, tape, 44).kind, 'next');
  assert.equal(judgeFootwork(starter, tape, 45).kind, 'late');
  tape.length = 0;
  for (const edge of first.slice(2))
    assert.equal(stampFootwork(tape, edge), undefined);
  tape.length = 0;
  for (const edge of first.slice(0, -1)) stampFootwork(tape, edge);
  assert.equal(stampFootwork(tape, last), starter);
  assert.equal(stampFootwork(tape, last), undefined);
  assert.equal(stampFootwork(tape, { ...last, tick: 61 }), undefined);
});

void test('a down during an active show cannot contribute to any of the fifty commands', () => {
  for (const piece of FOOTWORK) {
    const row = firstFingering(piece.code);
    for (let i = 0; i < row.length; i++) {
      const mixed = row.map(
        (p, j): FootPress => (j === i ? { ...p, duringShow: true } : p),
      );
      assert.equal(judgeFootwork(piece, mixed).kind, 'wrong', piece.code);
      assert.equal(stampPhrase(mixed), undefined, piece.code);
    }
  }
});

void test('a noisy alternating opening cannot synthesize a chord, a third button, or an easier claim inside a longer attempt', () => {
  for (const piece of FOOTWORK) {
    const row = firstFingering(piece.code);
    const head: FootPress = { key: 'R', tick: 0 };
    assert.equal(stampPhrase([head, ...row]), piece);
    const end = row.at(-1);
    if (!end) assert.fail('Missing finale');
    for (const held of ['L', 'P', 'R'] as const)
      assert.equal(
        stampPhrase([...row.slice(0, -1), { ...end, held }]),
        undefined,
      );
    for (const [i, p] of row.entries()) {
      if (!p.held) continue;
      const unheld = { key: p.key, tick: p.tick };
      assert.equal(
        stampPhrase([...row.slice(0, i), unheld, ...row.slice(i + 1)]),
        undefined,
      );
    }
  }
});
