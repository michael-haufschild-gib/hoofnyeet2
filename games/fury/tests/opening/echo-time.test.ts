import assert from 'node:assert/strict';
import test from 'node:test';
import { explode } from '../../src/sim/combat/blast';
import { rampage, startRampage } from '../../src/sim/combat/slay';
import { stepGadgets } from '../../src/sim/gear/gadgets';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';

function blasts(s: FuryState, tick: number) {
  s.step = tick;
  s.time = tick * STEP;
  s.events.length = 0;
  stepGadgets(s);
  return s.events.filter((e) => e.type === 'blast').length;
}

void test('the same aftershock lands on the 48th tick at the opening, after Again and on a long tour', () => {
  for (const base of [0, 360, 106442, 135197]) {
    const s = createFury({ seed: 11, perks: ['aftershock'] });
    const start = base + 187;
    s.step = start;
    s.time = s.step * STEP;
    explode(s, 1, 230, 42);
    assert.equal(blasts(s, start + 47), 0);
    assert.equal(blasts(s, start + 48), 1);
    assert.equal(blasts(s, start + 49), 0);
  }
});

void test('a frog due between ticks still waits for the following tick before hitting the lane', () => {
  const s = createFury({ seed: 11 });
  s.strikes.push({
    at: 0.5 + 0.08,
    side: -1,
    d: 260,
    r: 64,
    echo: false,
    cause: 'gadget',
  });
  assert.equal(blasts(s, 69), 0);
  assert.equal(blasts(s, 70), 1);
  assert.equal(blasts(s, 71), 0);
});

void test('a ten-second Rampage expires after 1200 ticks on both the original clock and the retry clock', () => {
  for (const start of [66, 426, 106442 + 66]) {
    const s = createFury({ seed: 11 });
    s.step = start;
    s.time = start * STEP;
    startRampage(s, 10);
    assert.equal(rampage(s, (start + 1199) * STEP), true);
    assert.equal(rampage(s, (start + 1200) * STEP), false);
  }
});

void test('an empty fridge checks again every six ticks on the original clock and the retry clock', () => {
  for (const start of [1799, 2159, 106442 + 1799]) {
    const s = createFury({ seed: 11 });
    const now = start * STEP;
    s.freezer = {
      side: 1,
      d: 290,
      ammo: 1,
      land: now - 1,
      next: now,
      until: now + 2,
    };
    blasts(s, start);
    const due = s.freezer.next;
    blasts(s, start + 5);
    assert.equal(s.freezer.next, due);
    blasts(s, start + 6);
    assert.equal(Math.round(s.freezer.next / STEP), start + 12);
  }
});
