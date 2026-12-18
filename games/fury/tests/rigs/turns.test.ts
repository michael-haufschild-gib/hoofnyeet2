import assert from 'node:assert/strict';
import test from 'node:test';
import { modsFor } from '../../src/sim/gear/perks';
import { STEP } from '../../src/sim/tuning';
import { marchingSheep } from '../combat/entrants';
import { ponyRing } from './pony-ring';
import { shoeTip } from './shoe-tip';

void test('a key arriving between two ticks turns only the drawing and preserves a loaded heel on the other side', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  marchingSheep(state, STEP, -1);
  step('L');
  pony.strike(-1, -98, -40, state.time);
  const before = structuredClone(state);
  pony.update(state, state.time, 0, 1, 1);
  assert.equal(pony.view.scale.x, -1);
  const tip = shoeTip(pony, -1);
  assert.deepEqual([Math.round(tip.x), Math.round(tip.y)], [-98, -40]);
  assert.deepEqual(state, before);
  draw();
  assert.equal(pony.view.scale.x, 1);
});

void test('rapid reversals turn the hindquarters on every press while both legs recover independently', (t) => {
  const { pony, step, draw, state } = ponyRing(t);
  let kicks = 0;
  for (let i = 0; i < 96; i++) {
    const right = Math.floor(i / 6) % 2 === 0;
    const events = i % 6 === 0 ? step(right ? 'R' : 'L') : step();
    for (const ev of events) if (ev.type === 'kick') kicks++;
    draw();
    const rear = right ? 1 : -1;
    assert.equal(pony.view.scale.x, -rear, 'tick ' + state.step);
  }
  assert.equal(kicks, 13);
});

void test('the last press wins when both recovering legs are tapped on one tick, even when the earlier leg releases first', (t) => {
  const { pony, step, draw, state } = ponyRing(t);
  step('R');
  step('L');
  step('R', 'L');
  for (let i = 3; i <= 17; i++) {
    draw();
    assert.equal(pony.view.scale.x, 1, 'tick ' + state.step);
    step();
  }
  assert.equal(state.tally.whiffs, 4);
});

void test('Spare Eyes turns Buttercup and gathers a heel before the sheep is in reach, without spending the strike', (t) => {
  const { pony, state, draw, step } = ponyRing(t);
  state.mods = modsFor(['eyes']);
  marchingSheep(state, 0.4, 1);
  const events = step('R');
  assert.equal(state.pony.queued[1]?.bided, true);
  assert.equal(
    events.some((ev) => ev.type === 'kick'),
    false,
  );
  draw();
  assert.equal(pony.view.scale.x, -1);
  const heel = shoeTip(pony, 1);
  for (let i = 0; i < 10; i++) step();
  draw();
  assert.ok(shoeTip(pony, 1).y < heel.y - 4);
  assert.equal(state.tally.kills, 0);
  while (state.step < 42) step();
  assert.equal(state.tally.kills, 1);
  assert.equal(state.tally.whiffs, 0);
});

void test('a delayed counter reaches across on the far hind heel without stealing the newer turn', (t) => {
  const { pony, state, draw, step } = ponyRing(t);
  state.mods = modsFor(['eyes']);
  marchingSheep(state, 0.4, 1);
  step('R');
  step('L');
  while (state.step < 60 && state.tally.kills === 0) step();
  assert.equal(state.tally.kills, 1);
  assert.equal(state.pony.lastKick.side, 1);
  const at = state.time;
  for (let i = 0; i <= 6; i++) {
    pony.strike(1, 122, -42, at);
    draw();
    assert.equal(pony.view.scale.x, 1);
    const tip = shoeTip(pony, 1);
    assert.deepEqual([Math.round(tip.x), Math.round(tip.y)], [122, -42]);
    assert.equal(state.step, Math.round(at / STEP) + i);
    step();
  }
});
