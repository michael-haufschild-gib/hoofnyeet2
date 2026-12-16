import assert from 'node:assert/strict';
import test from 'node:test';
import { dmath } from '../src/index.ts';
import {
  dmathDigests,
  type DMathName,
  type DMathVectors,
  dmathVectors,
} from './support/dmath-vectors.ts';
import { bitsOf, fromBits } from './support/ulps.ts';
import { readFixture } from './support/vectors.ts';

const recorded = readFixture('dmath-vectors.json') as DMathVectors;
const NAMES: DMathName[] = [
  'sin',
  'cos',
  'atan2',
  'acos',
  'exp',
  'ipow',
  'hypot',
];

void test('every dmath function returns the recorded bits for each of its recorded inputs', () => {
  assert.deepEqual(Object.keys(recorded.vectors).sort(), [...NAMES].sort());
  for (const name of NAMES) {
    const call = dmath[name] as (...args: number[]) => number;
    const vectors = recorded.vectors[name];
    assert.ok(
      vectors.length >= 40,
      name + ' has ' + vectors.length + ' vectors',
    );
    for (const [inputs, output] of vectors) {
      const args = inputs.map(fromBits);
      assert.equal(
        bitsOf(call(...args)),
        output,
        `${name}(${inputs.join(', ')})`,
      );
    }
  }
});

void test('each function hashes its outputs for 8000 seeded inputs to the recorded digest, pinning every last bit', () => {
  const digests = dmathDigests();
  assert.deepEqual(Object.keys(digests).sort(), [...NAMES].sort());
  for (const name of NAMES) {
    assert.equal(digests[name].count, 8000, name);
    assert.equal(digests[name].hash, recorded.digests[name].hash, name);
  }
});

void test('the recorded dmath vectors are exactly what the generator in tests/support produces today', () => {
  assert.deepEqual(dmathVectors(), recorded);
});

void test('the vector inputs cover signed zeros, both infinities and NaN for every unary function', () => {
  for (const name of ['sin', 'cos', 'acos', 'exp'] as const) {
    const inputs = new Set(recorded.vectors[name].map(([args]) => args[0]));
    for (const bits of [
      '0000000000000000',
      '8000000000000000',
      '7ff0000000000000',
      'fff0000000000000',
      'nan',
    ])
      assert.ok(inputs.has(bits), name + ' lacks ' + bits);
  }
});
