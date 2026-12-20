import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCost } from '../../src/sim/types/special';
import type { FuryAction } from '../../src/sim/def';
import { settledTap } from './fingering';
import { specialCharge } from '../../src/sim/combat/charge';
import type { FuryState } from '../../src/sim/types/types';
import {
  commandArena,
  advanceQuietly,
  specialFires,
  checkBankedTap,
  marchingSheep,
  playButtons,
} from '../combat/entrants';

function pressAt(s: FuryState, tick: number, ...actions: FuryAction[]) {
  advanceQuietly(s, tick - 1);
  assert.equal(s.step + 1, tick);
  return playButtons(s, ...actions);
}

function solo(learned: boolean) {
  const s = commandArena();
  if (learned) {
    pressAt(s, 1, 'L');
    pressAt(s, 15, 'L');
    pressAt(s, 39, 'P');
  }
  advanceQuietly(s, 59);
  marchingSheep(s, s.time, -1);
  return s;
}

void test('a second SPECIAL cannot retime or cancel the first solo claim even if it pairs with POWER', () => {
  for (const learned of [true, false]) {
    for (const gap of [0, 1, 3, 4]) {
      for (const paired of [true, false]) {
        const s = solo(learned);
        const second: FuryAction[] = ['sDown', 'sUp'];
        if (paired) second.push({ key: 'P', held: 'S' });
        const first = pressAt(s, 60, 'sDown', 'sUp', ...(gap ? [] : second));
        assert.deepEqual(specialFires(first), []);
        for (let tick = 61; tick <= 64; tick++) {
          const events =
            tick === 60 + gap ? playButtons(s, ...second) : playButtons(s);
          assert.equal(specialFires(events).length, tick === 64 ? 1 : 0);
        }
        assert.equal(s.meter.special?.startTick, 64);
        assert.equal(
          s.meter.special?.footwork?.code,
          learned ? 'LLRR.LL' : undefined,
        );
        assert.equal(s.tally.lastSpecial?.uses, learned ? undefined : 1);
        advanceQuietly(s, 72);
        assert.equal(s.meter.solo, undefined);
      }
    }
  }
});

function boot() {
  const s = commandArena();
  pressAt(s, 4, 'L');
  pressAt(s, 28, 'L');
  pressAt(s, 34, 'P');
  pressAt(s, 57, 'R');
  pressAt(s, 74, 'P');
  pressAt(s, 98, 'R');
  return s;
}

void test('an irregular Boot crosses a song change in either pair order and keeps the ordinary draw', () => {
  for (const from of ['P', 'S']) {
    const s = boot();
    s.grid.beat = 60 / 219.648;
    if (from === 'P') {
      pressAt(s, 122, 'P');
      pressAt(s, 126, { key: 'S', held: 'P' }, 'sUp');
    } else {
      pressAt(s, 122, 'sDown', 'sUp');
      pressAt(s, 126, { key: 'P', held: 'S' });
    }
    s.grid.beat = 60 / 108;
    advanceQuietly(s, 149);
    const fire = specialFires(settledTap(s));
    assert.deepEqual(fire, [
      {
        type: 'special',
        id: 'quake',
        stage: 'fire',
        footwork: { code: 'LLRR.LLR', side: -1 },
      },
    ]);
    assert.equal(s.meter.special?.startTick, 154);
    assert.equal(specialCharge(s), specialCost(s.stop));
    assert.equal(s.tally.lastSpecial, undefined);
  }
});

void test('splitting either order of the Boot pair protects the final SPECIAL without earning the command', () => {
  for (const gap of [5, 12, 24, 42]) {
    for (const first of ['P', 'S']) {
      const s = boot();
      pressAt(s, 122, first === 'P' ? 'P' : 'sDown');
      if (first === 'S') pressAt(s, 123, 'sUp');
      if (first === 'P') pressAt(s, 122 + gap, 'sDown', 'sUp');
      else pressAt(s, 122 + gap, 'P');
      advanceQuietly(s, 145 + gap);
      assert.deepEqual(specialFires(settledTap(s)), []);
      assert.equal(s.meter.resting, undefined);
      assert.equal(specialCharge(s), specialCost(s.stop));
      checkBankedTap(s);
    }
  }
});

void test('a stale POWER followed by a new ordinary SPECIAL neither shadows the tap nor upgrades it to a Boot', () => {
  const s = boot();
  pressAt(s, 122, 'P', { key: 'S', held: 'P' }, 'sUp');
  advanceQuietly(s, 164);
  marchingSheep(s, s.time, -1);
  assert.deepEqual(specialFires(settledTap(s)), [
    { type: 'special', id: 'quake', stage: 'fire' },
  ]);
  assert.equal(s.meter.special?.startTick, 169);
  assert.equal(s.tally.lastSpecial?.uses, 1);
});

void test('a split kick pair in Cattle Scan keeps both SPECIAL presses from spending gold', () => {
  for (const gap of [5, 24, 42]) {
    const s = commandArena();
    pressAt(s, 1, 'L');
    pressAt(s, 25, 'P');
    pressAt(s, 49, 'R');
    pressAt(s, 73, 'R');
    pressAt(s, 73 + gap, 'L');
    pressAt(s, 97 + gap, 'L');
    pressAt(s, 121 + gap, 'R');
    pressAt(s, 145 + gap, 'sDown', 'sUp');
    pressAt(s, 149 + gap, { key: 'P', held: 'S' });
    advanceQuietly(s, 172 + gap);
    assert.deepEqual(specialFires(settledTap(s)), []);
    checkBankedTap(s);
  }
});
