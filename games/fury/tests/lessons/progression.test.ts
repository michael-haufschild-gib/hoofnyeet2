import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTWORK } from '../../src/sim/footwork';
import { powerCount } from '../../src/sim/types/footwork';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import { SPECIAL_COST } from '../../src/sim/types/special';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { leadToFinal } from './player';

function stageAt(level: number) {
  const s = chargedWave();
  s.stop = level - 1;
  s.grid.beat = 1 / 3;
  marchingSheep(s, s.time + 400, 1);
  return s;
}

void test('a mash before level twenty ignores the hidden pad and spends a real SPECIAL on the down edge', () => {
  for (const level of [1, 10, 19]) {
    const s = stageAt(level);
    playButtons(s, 'L', 'P', 'R');
    assert.equal(s.footwork, undefined);
    const events = playButtons(s, 'sDown');
    assert.equal(s.meter.special?.id, 'quake');
    assert.equal(s.meter.special?.footwork, undefined);
    assert.equal(
      events.filter((e) => e.type === 'special' && e.stage === 'fire').length,
      1,
    );
    playButtons(s, 'sUp');
    assert.equal(s.meter.solo, undefined);
  }
});

void test('level twenty debuts Contempt of Hoof while a flawless Bench Press keeps the ordinary SPECIAL', () => {
  for (const level of [20, 23, 24]) {
    for (const code of ['LLRR.LL', 'LLRR.RR'] as const) {
      const s = stageAt(level);
      leadToFinal(s, code);
      const enabled = code === 'LLRR.LL' || level === 24;
      const events = playButtons(s, 'sDown', 'sUp');
      assert.equal(
        events.filter((e) => e.type === 'special' && e.stage === 'fire').length,
        enabled ? 1 : 0,
      );
      assert.equal(s.meter.special?.footwork?.code, enabled ? code : undefined);
      assert.equal(specialCharge(s), SPECIAL_COST);
      assert.equal(s.meter.resting?.[0]?.code, enabled ? code : undefined);
      if (!enabled) {
        assert.equal(specialReady(s), true);
        playButtons(s, 'S');
        assert.equal(s.meter.special?.id, 'quake');
      }
    }
  }
});

void test('each seeded tour starts with one at twenty and adds exactly one entry after every gap of two to five fights', () => {
  const timings: number[] = [];
  const gaps = new Set<number>();
  for (let seed = 0; seed < 256; seed++) {
    let level = 19,
      previous = 0;
    assert.equal(powerCount(seed, 18), 0);
    for (let i = 1; i <= 50; i++) {
      while (level < 265 && powerCount(seed, level - 1) < i) level++;
      assert.equal(powerCount(seed, level - 1), i);
      if (i === 1) assert.equal(level, 20);
      else gaps.add(level - previous);
      previous = level;
    }
    assert.equal(powerCount(seed, 500), 50);
    timings.push(level);
  }
  assert.deepEqual(
    [...gaps].sort((a, b) => a - b),
    [2, 3, 4, 5],
  );
  assert.equal(timings[11], 197);
  assert.equal(timings[12], 196);
  const mean = timings.reduce((a, b) => a + b, 0) / timings.length;
  assert.ok(mean > 188 && mean < 195, 'unexpected full book level ' + mean);
});

void test('all fifty commands work on their own night and keep a ready SPECIAL on a locked attempt the night before', () => {
  let level = 20;
  for (const [index, { code }] of FOOTWORK.entries()) {
    while (level < 265 && powerCount(11, level - 1) <= index) level++;
    for (const when of [level - 1, level]) {
      if (when < 20) continue;
      const s = stageAt(when);
      leadToFinal(s, code);
      playButtons(s, 'sDown', 'sUp');
      assert.equal(
        s.meter.special?.footwork?.code,
        when === level ? code : undefined,
        code + ' / ' + when,
      );
      assert.equal(specialCharge(s), SPECIAL_COST);
      assert.equal(s.tally.lastSpecial, undefined);
      assert.equal(
        s.meter.resting?.[0]?.code,
        when === level ? code : undefined,
      );
    }
  }
  assert.equal(level, 197);
});
