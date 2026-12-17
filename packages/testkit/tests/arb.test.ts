import assert from 'node:assert/strict';
import test from 'node:test';
import fc from 'fast-check';
import { replay, stateHash } from '../../core/src/index.ts';
import { arb, divergence } from '../src/index.ts';
import { markedWalkSim, type WalkAction, walkSim } from './support/walk-sim.ts';

const action: fc.Arbitrary<WalkAction> = fc.oneof(
  fc.constantFrom<WalkAction>('left', 'right'),
  fc.record({ jump: fc.integer({ min: -5, max: 5 }) }),
);

const plans = fc.record({
  options: fc.record({
    seed: fc.nat(),
    width: fc.integer({ min: 1, max: 40 }),
  }),
  inputs: fc.array(fc.tuple(fc.nat({ max: 90 }), action), { maxLength: 30 }),
});

void test('arb.log puts the first input at tick 1 + gap, the next gap ticks later, a gap of 0 in the same tick, and ends CHECK_EVERY past the last', () => {
  const log = arb.log(walkSim)({
    options: { seed: 3, width: 9 },
    inputs: [
      [4, 'right'],
      [0, 'left'],
      [10, { jump: 3 }],
    ],
  });
  assert.deepEqual(log.inputs, [
    [5, 'right'],
    [5, 'left'],
    [15, { jump: 3 }],
  ]);
  assert.equal(log.end, 135);
  assert.deepEqual(
    log.checks.map(([tick]) => tick),
    [0, 120],
  );
});

void test('arb.log of a plan with no inputs steps only the tail', () => {
  const log = arb.log(walkSim, { tail: 7 })({
    options: { seed: 3, width: 9 },
    inputs: [],
  });
  assert.equal(log.end, 7);
  assert.deepEqual(log.inputs, []);
});

void test('arb.log refuses a negative gap and a tail that is not a tick count', () => {
  const play = arb.log(walkSim);
  assert.throws(
    () => play({ options: { seed: 1, width: 3 }, inputs: [[-1, 'left']] }),
    /gaps are tick counts \(fc.nat\(\)\), not -1/,
  );
  assert.throws(
    () => arb.log(walkSim, { tail: 1.5 }),
    /tail must be a tick count, not 1.5/,
  );
});

void test('on 100 generated runs, every arb.log log of the walk sim replays to its own checks, twice to the same state, with no divergence', () => {
  fc.assert(
    fc.property(plans.map(arb.log(walkSim)), (log) => {
      const first = replay(walkSim, log);
      const second = replay(walkSim, log);
      assert.equal(first.mismatch, null);
      assert.equal(stateHash(second.state), stateHash(first.state));
      assert.equal(divergence(walkSim, walkSim, log), null);
    }),
    { numRuns: 100, seed: 2024 },
  );
});

void test('the same property fails for a sim with hidden state, and fast-check shrinks the plan through arb.log to one jump of 4 at tick 1 on a ring of 1', () => {
  const marked = markedWalkSim();
  const result = fc.check(
    fc.property(
      plans.map(arb.log(marked)),
      (log) => divergence(marked, marked, log) === null,
    ),
    { numRuns: 100, seed: 2024 },
  );
  assert.equal(result.failed, true);
  assert.equal(result.numShrinks > 0, true);
  const [log] = result.counterexample ?? [];
  assert.deepEqual(log?.header.options, { seed: 0, width: 1 });
  assert.deepEqual(log?.inputs, [[1, { jump: 4 }]]);
});
