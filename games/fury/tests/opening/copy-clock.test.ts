import assert from 'node:assert/strict';
import test from 'node:test';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { marchingSheep, playButtons } from '../combat/entrants';

function launch(start: number) {
  const s = createFury({ seed: 11, perks: ['carbon'] });
  s.step = start - 1;
  s.time = s.step * STEP;
  s.stop = 96;
  s.phase = 'wave';
  s.meter.weapon = 'piano';
  s.meter.meter = 1;
  s.meter.armed = true;
  marchingSheep(s, s.time + 12, 1);
  marchingSheep(s, s.time + 0.5, -1);
  const out = playButtons(s, 'L');
  assert.equal(out.find((e) => e.type === 'super')?.weapon, 'piano');
  return s;
}

void test('a copied piano arms at tick 174 and fires on the next press on the Continue, Again and carried clocks', () => {
  for (const start of [1462, 1462 + 360, 1462 + 10640]) {
    const s = launch(start);
    while (s.step < start + 173) playButtons(s);
    assert.equal(s.meter.copy, false);
    const arm = playButtons(s);
    assert.equal(arm.find((e) => e.type === 'armed')?.weapon, 'piano');
    assert.equal(s.meter.copy, true);
    const right = marchingSheep(s, s.time + 0.5, 1);
    const out = playButtons(s, 'R');
    assert.equal(out.find((e) => e.type === 'super')?.side, 1);
    assert.equal(out.find((e) => e.type === 'kill')?.uid, right.uid);
    assert.equal(s.meter.copyAt, 0);
    assert.equal(s.tally.whiffs, 0);
  }
});

void test('level 97 piano cover protects the opposite lane until tick 72 on Continue, Again and carried clocks', () => {
  for (const start of [1462, 1462 + 360, 1462 + 10640]) {
    const s = launch(start);
    while (s.step < start + 70) playButtons(s);
    const early = marchingSheep(s, s.time - 0.4, 1);
    assert.equal(playButtons(s).find((e) => e.type === 'bonk')?.uid, early.uid);
    assert.equal(s.tally.hurts, 0);
    const late = marchingSheep(s, s.time - 0.4, 1);
    assert.equal(playButtons(s).find((e) => e.type === 'hurt')?.uid, late.uid);
    assert.equal(s.pony.excused[1], s.pony.invuln);
    assert.equal(s.step, start + 72);
    assert.equal(s.meter.sweep.until, (start + 156) * STEP);
  }
});

void test('the last sweeping piano tick clears a sheep and the next arrival survives on each clock', () => {
  for (const start of [1462, 1462 + 360, 1462 + 10640]) {
    const s = launch(start);
    while (s.step < start + 154) playButtons(s);
    const early = marchingSheep(s, s.time + 0.3, -1);
    assert.equal(playButtons(s).find((e) => e.type === 'kill')?.uid, early.uid);
    const late = marchingSheep(s, s.time + 0.3, -1);
    playButtons(s);
    assert.equal(s.pony.invuln, (start + 72) * STEP);
    assert.equal(s.meter.sweep.until, s.time);
    assert.equal(s.enemies.includes(late), true);
  }
});
