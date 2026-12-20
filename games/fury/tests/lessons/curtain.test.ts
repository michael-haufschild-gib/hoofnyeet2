import assert from 'node:assert/strict';
import test from 'node:test';
import { createFury } from '../../src/sim/sim';
import { KNOCKOUT_TIME, STEP } from '../../src/sim/tuning';
import { awardAfter, awardWindow } from '../../src/sim/types/lessons';
import { powerCount } from '../../src/sim/types/footwork';
import { FOOTWORK } from '../../src/sim/footwork';
import { FOOTWORK_BILL } from '../../src/content/footwork';
import { moveTargets } from '../../src/ui/moves/rehearsal';

void test('an uninterrupted tour announces each new page once at the previous verdict and its own level gets the move', () => {
  for (const seed of [11, 777, 90210, 0, 71172]) {
    const seen: number[] = [];
    for (let stop = 0; stop <= 268; stop++) {
      const earned = awardAfter({ seed, stop });
      if (!earned) continue;
      assert.equal(powerCount(seed, stop), earned - 1);
      assert.equal(powerCount(seed, stop + 1), earned);
      const number = FOOTWORK[earned - 1] ?? assert.fail('Missing lesson');
      assert.ok(FOOTWORK_BILL[number.code].payoff.length > 8);
      assert.ok(moveTargets(number).spoken.length > 8);
      seen.push(earned);
    }
    assert.deepEqual(
      seen,
      Array.from({ length: 50 }, (_, i) => i + 1),
    );
  }
});

void test('the reveal waits until the knockout finishes and stays available through the shop and direct travel only', () => {
  const s = createFury({ seed: 11 });
  s.stop = 18;
  s.phase = 'clear';
  s.since = 3;
  s.time = 3 + KNOCKOUT_TIME - STEP;
  assert.equal(awardAfter(s), 1);
  assert.equal(awardWindow(s), false);
  s.time = 3 + KNOCKOUT_TIME;
  assert.equal(awardWindow(s), true);
  for (const phase of [
    'pick',
    'travel',
    'intro',
    'wave',
    'boss',
    'dead',
    'demolition',
  ] as const) {
    s.phase = phase;
    assert.equal(awardWindow(s), phase === 'pick' || phase === 'travel');
  }
  s.stop++;
  assert.equal(awardAfter(s), 0);
});
