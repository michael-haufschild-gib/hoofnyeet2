import assert from 'node:assert/strict';
import test from 'node:test';
import {
  visionAt,
  visionDef,
  visionNumber,
  VISIONS,
} from '../lib/fury/gear/visions';
import { lastWords, vigil } from '../lib/fury/view/quips';

const SEEDS = Array.from({ length: 40 }, (_, index) => index * 7919 + 3);

void test('every run meets the gore rain as its first vision, at level four', () => {
  for (const seed of SEEDS) {
    assert.deepEqual(
      [0, 1, 2, 4].map((stop) => visionAt(seed, stop, false)),
      [null, null, null, null],
    );
    assert.equal(visionAt(seed, 3, false), 'rain');
    const second = visionAt(seed, 5, false);
    assert.ok(second !== null && second !== 'rain');
  }
});

void test('from the second lap every level has a vision and a lap of them shows all seven', () => {
  for (const seed of SEEDS) {
    const lap = Array.from({ length: VISIONS.length }, (_, index) =>
      visionAt(seed, 14 + index, false),
    );
    assert.equal(new Set(lap).size, VISIONS.length);
    assert.equal(lap[0], 'rain');
    assert.ok(lap.every((id) => id !== null));
  }
});

void test('with the lights out only visions that stay bright are handed out', () => {
  for (const seed of SEEDS) {
    for (let stop = 3; stop < 40; stop += 1) {
      const vision = visionAt(seed, stop, true);
      if (vision === null) continue;
      assert.equal(visionDef(vision).bright, true);
      assert.notEqual(vision, 'rain');
    }
  }
});

void test('the colour grade knows the gore rain as vision seven and no vision as nought', () => {
  assert.equal(visionNumber(null), 0);
  assert.equal(visionNumber('noir'), 1);
  assert.equal(visionNumber('rain'), 7);
  assert.equal(visionDef('rain').name, 'THE GIBLETRIX');
});

void test('the reaper and the dying have a line for every roll, and every line can come up', () => {
  const rolls = Array.from({ length: 200 }, (_, index) => index / 200);
  const vigils = new Set(rolls.map(vigil));
  const words = new Set(rolls.map(lastWords));
  assert.equal(vigils.size, 5);
  assert.equal(words.size, 12);
  for (const line of [...vigils, ...words]) {
    assert.equal(line, line.toUpperCase());
    assert.ok(line.length >= 4 && line.length <= 26);
  }
});
