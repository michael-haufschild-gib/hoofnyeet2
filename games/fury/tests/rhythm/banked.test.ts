import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCost } from '../../src/sim/types/special';
import type { FuryAction } from '../../src/sim/def';
import { bossTrack, lapRate, trackBeat } from '../../src/sim/chart/music';
import { specialCharge } from '../../src/sim/combat/charge';
import type { FuryState } from '../../src/sim/types/types';
import {
  commandArena,
  advanceQuietly,
  specialFires,
  checkBankedTap,
  playButtons,
} from '../combat/entrants';

function pressAt(s: FuryState, tick: number, ...actions: FuryAction[]) {
  advanceQuietly(s, tick - 1);
  return playButtons(s, ...actions);
}

function boot() {
  const s = commandArena();
  s.grid.beat = trackBeat(bossTrack(80), lapRate(80));
  // The title recording's half beats fall 22.5 ticks apart. A 30 Hz
  // touch screen reports the first available frame after each.
  pressAt(s, 4, 'L');
  pressAt(s, 28, 'L');
  pressAt(s, 52, 'P');
  pressAt(s, 72, 'R');
  pressAt(s, 96, 'P');
  pressAt(s, 120, 'R');
  return s;
}

void test('a practiced boot at title speed works over the late boss song in either chord order and leaves gold intact', () => {
  for (const from of ['P', 'S']) {
    const s = boot();
    if (from === 'P') {
      pressAt(s, 140, 'P');
      pressAt(s, 144, { key: 'S', held: 'P' });
    } else {
      pressAt(s, 140, 'sDown');
      pressAt(s, 144, { key: 'P', held: 'S' });
    }
    pressAt(s, 152, 'sUp');
    pressAt(s, 164, 'sDown');
    pressAt(s, 172, 'sUp');
    assert.equal(s.meter.special?.footwork?.code, 'LLRR.LLR');
    assert.equal(specialCharge(s), specialCost(s.stop));
    assert.equal(s.tally.lastSpecial, undefined);
  }
});

void test('a title speed boot with two separate touches instead of a chord saves the bank for the very next tap', () => {
  for (const gap of [8, 12]) {
    const s = boot();
    pressAt(s, 140, 'P');
    pressAt(s, 140 + gap, 'sDown');
    pressAt(s, 148 + gap, 'sUp');
    pressAt(s, 164, 'sDown');
    pressAt(s, 172, 'sUp');
    assert.equal(s.meter.special, undefined);

    assert.equal(specialCharge(s), specialCost(s.stop));
    checkBankedTap(s);
  }
});

void test('splitting POWER and SPECIAL in a three-count after the long approach leaves gold for the next solo press', () => {
  for (const gap of [8, 10, 16]) {
    const s = commandArena();
    s.grid.beat = 60 / 174;
    pressAt(s, 1, 'L');
    pressAt(s, 29, 'P');
    pressAt(s, 56, 'R');
    pressAt(s, 84, 'R');
    pressAt(s, 88, { key: 'L', held: 'R' });
    pressAt(s, 139, 'L');
    pressAt(s, 167, 'R');
    pressAt(s, 194, 'P');
    pressAt(s, 194 + gap, 'sDown');
    pressAt(s, 200 + gap, 'sUp');
    pressAt(s, 249, 'sDown');
    assert.deepEqual(specialFires(pressAt(s, 255, 'sUp')), []);
    assert.equal(specialCharge(s), specialCost(s.stop));
    checkBankedTap(s);
  }
});

void test('a rushed right tap before the split three-count Boot leaves the last SPECIAL unspent', () => {
  const s = commandArena();
  s.grid.beat = 60 / 174;
  pressAt(s, 1, 'L');
  pressAt(s, 29, 'L');
  pressAt(s, 56, 'P');
  pressAt(s, 84, 'R');
  pressAt(s, 111, 'P');
  pressAt(s, 124, 'R');
  pressAt(s, 173, 'P');
  pressAt(s, 183, 'sDown');
  pressAt(s, 189, 'sUp');
  pressAt(s, 194, 'sDown');
  assert.deepEqual(specialFires(pressAt(s, 200, 'sUp')), []);
  checkBankedTap(s);
});

void test('two separate kicks in place of a required chord leave gold available after the normal POWER grace', () => {
  const s = commandArena();
  s.grid.beat = 60 / 174;
  pressAt(s, 1, 'L');
  pressAt(s, 28, 'P');
  pressAt(s, 56, 'R');
  pressAt(s, 84, 'R');
  pressAt(s, 96, 'L');
  pressAt(s, 140, 'L');
  assert.deepEqual(specialFires(pressAt(s, 167, 'R')), []);
  advanceQuietly(s, 199);
  checkBankedTap(s);
});

void test('the first broken pair of Factory Reset keeps its second broken pair from spending gold on a fast boss', () => {
  const s = commandArena();
  s.grid.beat = 60 / 174;
  const taps = [
    [1, 'P'],
    [29, 'R'],
    [56, 'R'],
    [60, { key: 'P', held: 'R' }],
    [111, 'L'],
    [115, { key: 'R', held: 'L' }],
    [167, 'P'],
    [177, 'sDown'],
    [183, 'sUp'],
    [222, 'P'],
    [249, 'L'],
    [253, { key: 'R', held: 'L' }],
    [304, 'P'],
    [314, 'sDown'],
    [320, 'sUp'],
    [332, 'sDown'],
    [338, 'sUp'],
  ] as const;
  for (const [tick, tap] of taps)
    assert.deepEqual(specialFires(pressAt(s, tick, tap)), []);
  checkBankedTap(s);
});
