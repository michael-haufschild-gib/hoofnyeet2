import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTWORK } from '../../src/sim/footwork';
import { practiceStep } from '../../src/ui/moves/rotation';
import { coverGuide } from '../../src/ui/moves/cover';
import { createFury } from '../../src/sim/sim';
import { powerCount } from '../../src/sim/types/footwork';

void test('the first lesson spells out four presses and the next practice drill stays inside each earned set', () => {
  const first = FOOTWORK[0] ?? assert.fail('No opener');
  const one = practiceStep(first, 1);
  assert.equal(one?.more, false);
  assert.equal(one?.invite, 'HOOF twice. POWER, then SPECIAL.');
  for (let earned = 1; earned <= FOOTWORK.length; earned++) {
    for (const [i, move] of FOOTWORK.entries()) {
      const guide = practiceStep(move, earned);
      if (i >= earned) assert.equal(guide, null);
      if (!guide) continue;
      assert.equal(guide.more, earned > 1);
      assert.ok(guide.next < earned);
      if (guide.more) assert.notEqual(guide.next, i);
    }
  }
});

void test('a second lesson leads straight back to the first until another act in the rehearsal loop unlocks', () => {
  const second = FOOTWORK[1] ?? assert.fail('No bench');
  for (const [earned, expected] of [
    [1, undefined],
    [2, 0],
    [3, 2],
    [4, 3],
    [5, 3],
    [6, 3],
    [7, 6],
    [50, 6],
  ] as const)
    assert.equal(practiceStep(second, earned)?.next, expected);
});

void test('a fresh suggestion near the end of the earned book never recommends a secret or a resting command', () => {
  const s = createFury({ seed: 11 });
  s.stop = 48;
  const count = powerCount(s.seed, s.stop);
  assert.equal(count, 7);
  s.tally.recent = FOOTWORK.slice(3, count).map((move) => move.code);
  s.meter.resting = [{ code: 'LLRR.LL', ticks: 100 }];
  const guide = coverGuide(s);
  assert.equal(guide?.rows.length, count);
  assert.equal(guide?.at, 1);
  assert.equal(guide?.tip, 'Fresh #02 in Moves. Repeats give less cover.');
});
