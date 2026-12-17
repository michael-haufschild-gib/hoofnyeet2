import assert from 'node:assert/strict';
import test from 'node:test';
import { bootstrap, sweep } from '../src/index.ts';
import { chaser, coinsTaken, walkSim } from './support/walk-sim.ts';

const ONE_TO_TWENTY = Array.from({ length: 20 }, (_, i) => i + 1);

void test('bootstrap of 1..20 keyed walk:coins is mean 10.5 with the 95 % interval [8.05, 12.85]', () => {
  assert.deepEqual(bootstrap(ONE_TO_TWENTY, 'walk:coins'), {
    n: 20,
    mean: 10.5,
    lo: 8.05,
    hi: 12.85,
  });
});

void test('bootstrap draws from its key: the same values keyed walk:moves give [7.9, 13.1]', () => {
  assert.deepEqual(bootstrap(ONE_TO_TWENTY, 'walk:moves'), {
    n: 20,
    mean: 10.5,
    lo: 7.9,
    hi: 13.1,
  });
});

void test('bootstrap of a constant is that constant on both ends, and of nothing is null', () => {
  assert.deepEqual(bootstrap([2, 2, 2], 'x'), { n: 3, mean: 2, lo: 2, hi: 2 });
  assert.equal(bootstrap([], 'x'), null);
});

void test('bootstrap refuses a confidence outside (0, 1) and a resample count that is not a positive integer', () => {
  assert.throws(
    () => bootstrap([1], 'x', { confidence: 1 }),
    /confidence must lie strictly between 0 and 1, not 1/,
  );
  assert.throws(
    () => bootstrap([1], 'x', { resamples: 0.5 }),
    /resamples must be a positive integer, not 0.5/,
  );
});

void test('a sweep of the chaser over seeds 1 to 10 to three coins reaches every time and estimates each numeric summary field', () => {
  const spec = {
    seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    options: (seed: number) => ({ seed, width: 24 }),
    bot: () => chaser,
    until: coinsTaken(3),
    maxTicks: 3000,
  };
  const result = sweep(walkSim, spec);
  assert.equal(result.runs.length, 10);
  assert.deepEqual(result.reached, { n: 10, mean: 1, lo: 1, hi: 1 });
  assert.deepEqual(Object.keys(result.stats), [
    'at',
    'coins',
    'end',
    'events',
    'moves',
  ]);
  assert.deepEqual(result.stats['coins'], { n: 10, mean: 3, lo: 3, hi: 3 });
  assert.deepEqual(result.stats['end'], {
    n: 10,
    mean: 14.7,
    lo: 11.2,
    hi: 18.5,
  });
  assert.deepEqual(sweep(walkSim, spec), result);
});

void test('a sweep whose runs hit maxTicks first counts them out of the reached share', () => {
  const result = sweep(walkSim, {
    seeds: [1, 2],
    options: (seed: number) => ({ seed, width: 24 }),
    bot: () => () => [],
    until: coinsTaken(1),
    maxTicks: 5,
  });
  assert.deepEqual(
    result.runs.map((run) => run.ended),
    ['maxTicks', 'maxTicks'],
  );
  assert.deepEqual(result.reached, { n: 2, mean: 0, lo: 0, hi: 0 });
});
