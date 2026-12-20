import assert from 'node:assert/strict';
import test from 'node:test';
import { explode } from '../../src/sim/combat/blast';
import { stepContacts } from '../../src/sim/combat/contact';
import { resolveTap } from '../../src/sim/combat/kick';
import { excuse, rampage, startRampage } from '../../src/sim/combat/slay';
import { stepGadgets } from '../../src/sim/gear/gadgets';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { marchingSheep } from '../combat/entrants';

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

void test('Emergency Beans excuses the miss 960 ticks later on every clock, never the miss one tick earlier', () => {
  for (const base of [0, 360, 19392, 106442]) {
    const s = createFury({ seed: 2641, perks: ['beans'] });
    s.phase = 'wave';
    for (const tick of [3440, 4399, 4400]) {
      s.step = base + tick;
      s.time = s.step * STEP;
      s.events.length = 0;
      resolveTap(s, tick === 4399 ? -1 : 1);
      const beans = s.events.filter((e) => e.type === 'beans');
      assert.equal(beans.length, tick === 4399 ? 0 : 1);
      assert.equal(s.tally.whiffs, tick === 3440 ? 0 : 1);
    }
  }
});

void test('a helmet shelters the 71st tick and releases the 72nd on a fresh clock and a long tour', () => {
  for (const base of [0, 360, 179641]) {
    const s = createFury({ seed: 2641 });
    s.phase = 'wave';
    s.pony.helmet = true;
    for (const offset of [0, 71, 72]) {
      s.step = base + 2212 + offset;
      s.time = s.step * STEP;
      s.events.length = 0;
      marchingSheep(s, s.time - 0.5, 1);
      stepContacts(s);
      assert.equal(
        s.events.at(-1)?.type,
        offset === 0 ? 'block' : offset === 71 ? 'bonk' : 'hurt',
      );
      assert.equal(s.tally.hurts, offset === 72 ? 1 : 0);
    }
  }
});

void test('the first unguarded press favours the nearer sheep and spends a helper excuse on the other hoof', () => {
  for (const base of [0, 360, 179641]) {
    for (const delay of [71, 72]) {
      const s = createFury({ seed: 2641 });
      s.phase = 'wave';
      s.stop = 33;
      s.pony.helmet = true;
      s.step = base + 2212;
      s.time = s.step * STEP;
      const blocked = marchingSheep(s, s.time - 0.5, -1);
      stepContacts(s);
      s.step = base + 2242;
      s.time = s.step * STEP;
      excuse(s, blocked);
      const grace = s.pony.excused[-1];
      s.step = base + 2212 + delay;
      s.time = s.step * STEP;
      const near = marchingSheep(s, s.time - 0.3, 1);
      const onBeat = marchingSheep(s, s.time, 1);
      resolveTap(s, -1);
      resolveTap(s, 1);
      const target = s.events.find((e) => e.type === 'hit')?.uid;
      assert.equal(target, delay === 71 ? onBeat.uid : near.uid);
      assert.equal(s.pony.excused[-1], delay === 71 ? grace : 0);
    }
  }
});

void test('a missed kick stays forgiven through the last tick of the allowance on both clocks', () => {
  for (const base of [0, 360, 179641]) {
    const s = createFury({ seed: 2641 });
    s.phase = 'wave';
    s.stop = 33;
    s.step = base + 211;
    s.time = s.step * STEP;
    marchingSheep(s, s.time - 0.5, 1);
    stepContacts(s);
    assert.equal(s.tally.hurts, 1);
    s.step += 144;
    s.time = s.step * STEP;
    resolveTap(s, 1);
    assert.equal(s.tally.whiffs, 0);
    assert.equal(s.pony.excused[1], 0);
    s.step++;
    s.time = s.step * STEP;
    resolveTap(s, -1);
    assert.equal(s.tally.whiffs, 1);
  }
});
