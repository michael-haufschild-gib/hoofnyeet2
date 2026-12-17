import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkGolden,
  divergence,
  type Golden,
  playSim,
  statePath,
  summaryDiff,
} from '../src/index.ts';
import {
  chaser,
  chattyWalkSim,
  coinsTaken,
  leakyWalkSim,
  type WalkAction,
  type WalkOptions,
  walkSim,
  walkSimDoubled,
} from './support/walk-sim.ts';

/** Seed 11 on a ring of 48 until 30 coins: 319 ticks, checks at 0, 120, 240. */
function recorded(): Golden<WalkAction, WalkOptions> {
  const played = playSim(walkSim, {
    options: { seed: 11, width: 48 },
    bot: chaser,
    until: coinsTaken(30),
    maxTicks: 5000,
  });
  return { ...played.log, summary: played.summary };
}

const FIX_START = '[AGENT FIX]: an unintended drift is a determinism bug';

void test('checkGolden on a golden the same sim recorded finds no problem, no mismatch and no summary change', () => {
  const golden = recorded();
  assert.equal(golden.end, 319);
  assert.deepEqual(checkGolden(walkSim, golden), {
    problems: [],
    mismatch: null,
    first: null,
    summary: {},
  });
});

void test('checkGolden of a rules 1 golden under the rules 2 sim reports the rules, the drift at the tick 240 check and the coins, then the fix', () => {
  const check = checkGolden(walkSimDoubled, recorded());
  assert.deepEqual(check.problems.slice(0, 3), [
    'recorded at rules 1; the sim is at rules 2',
    'state drifts at the check of tick 240',
    'summary.coins: golden 30, replay 43',
  ]);
  assert.equal(check.problems[3]?.startsWith(FIX_START), true);
  assert.deepEqual(check.mismatch, { tick: 240, kind: 'state' });
  assert.deepEqual(check.summary, { coins: [30, 43] });
  assert.equal(check.first, null);
});

void test('checkGolden with the reference build pins the drift to tick 209, the first doubled coin, at $.coins', () => {
  const check = checkGolden(walkSimDoubled, recorded(), { reference: walkSim });
  assert.deepEqual(check.first, { tick: 209, kind: 'state', path: '$.coins' });
});

void test('checkGolden refuses a log of another game without replaying it', () => {
  const golden = recorded();
  const other = { ...golden, header: { ...golden.header, game: 'fury' } };
  const check = checkGolden(walkSim, other);
  assert.equal(
    check.problems[0],
    'not a walk InputLog format 1 at 60 Hz: fury format 1 at 60 Hz',
  );
  assert.equal(check.mismatch, null);
});

void test('checkGolden reports checks the log lacks: a golden cut to its first check fails at tick 120', () => {
  const golden = recorded();
  const cut = { ...golden, checks: golden.checks.slice(0, 1) };
  const check = checkGolden(walkSim, cut);
  assert.deepEqual(check.mismatch, { tick: 120, kind: 'checks' });
  assert.equal(
    check.problems[0],
    'checks are not at ticks 0, 120, ..., 240: first difference at tick 120',
  );
});

void test('divergence of the walk sim with itself on a golden log is null', () => {
  assert.equal(divergence(walkSim, walkSim, recorded()), null);
});

void test('divergence of a sim with hidden state stepped by both runs finds tick 151, where the 301st step call adds a move', () => {
  const leaky = leakyWalkSim(301);
  assert.deepEqual(divergence(leaky, leaky, recorded()), {
    tick: 151,
    kind: 'state',
    path: '$.moves',
  });
});

void test('divergence reports events when the states agree but tick 10 raised one more event', () => {
  assert.deepEqual(divergence(walkSim, chattyWalkSim(10), recorded()), {
    tick: 10,
    kind: 'events',
  });
});

void test('divergence throws an [AGENT FIX] for a log whose inputs are out of order', () => {
  const golden = recorded();
  const shuffled = { ...golden, inputs: [...golden.inputs].reverse() };
  assert.throws(
    () => divergence(walkSim, walkSim, shuffled),
    /\[AGENT FIX\]: input 1 of this log is out of order or past end 319/,
  );
});

void test('statePath names the first differing place in canonical key order, and null for equal JSON data', () => {
  assert.equal(statePath({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 }), null);
  assert.equal(statePath({ x: -0 }, { x: 0 }), null);
  assert.equal(statePath({ a: 1, gone: undefined }, { a: 1 }), null);
  assert.equal(
    statePath({ b: { c: [1, 2, 3] }, a: 1 }, { a: 1, b: { c: [1, 2, 4] } }),
    '$.b.c[2]',
  );
  assert.equal(statePath({ z: 1, 'a b': 1 }, { z: 2, 'a b': 2 }), '$["a b"]');
  assert.equal(statePath({ list: [1, 2] }, { list: [1, 2, 3] }), '$.list[2]');
  assert.equal(statePath({ a: 1 }, { a: 1, b: 2 }), '$.b');
  assert.equal(statePath({ x: [1] }, { x: { 0: 1 } }), '$.x');
  assert.equal(statePath(1, 2), '$');
});

void test('summaryDiff lists each field that moved as [before, after], lists compared element by element', () => {
  assert.deepEqual(
    summaryDiff(
      { stops: 4, score: 10, levelSeconds: [1, 2] },
      { stops: 4, score: 12, levelSeconds: [1, 3], extra: 'x' },
    ),
    {
      extra: [undefined, 'x'],
      levelSeconds: [
        [1, 2],
        [1, 3],
      ],
      score: [10, 12],
    },
  );
  assert.deepEqual(summaryDiff({ a: [1, 2] }, { a: [1, 2] }), {});
});
