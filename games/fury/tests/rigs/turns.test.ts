import assert from 'node:assert/strict';
import test from 'node:test';
import { modsFor } from '../../src/sim/gear/perks';
import { STEP } from '../../src/sim/tuning';
import { marchingSheep } from '../combat/entrants';
import { contactStage } from '../support/contacts';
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

void test('a missed frame between a pig flip and a second kick pins each hind shoe to the newer sheep', (t) => {
  for (const side of [-1, 1] as const) {
    const { s, cast, draw, advance, pony } = contactStage(t);
    const first = marchingSheep(s, STEP, side);
    first.actor = 'piggy';
    first.kind = 'pinata';
    first.flips = 1;
    const second = marchingSheep(s, 12 * STEP + 0.15, side);
    const tap = side === 1 ? 'R' : 'L';
    draw();
    assert.equal(advance(tap).find((ev) => ev.type === 'flip')?.uid, first.uid);
    while (s.step < 11) advance();
    assert.equal(advance(tap).find((ev) => ev.type === 'hit')?.uid, second.uid);
    while (s.step < 15) advance();
    for (let i = 0; i < 4; i++) {
      if (i) advance();
      draw();
      const bank = cast.blows.point(first.uid);
      const wool = cast.blows.point(second.uid);
      if (!bank || !wool) throw new Error('Lost a compressed victim');
      const shoe = shoeTip(pony, side);
      assert.ok(Math.hypot(shoe.x - wool.x, shoe.y - wool.y) < 0.01);
      assert.ok(Math.hypot(shoe.x - bank.x, shoe.y - bank.y) > 16);
    }
  }
});

void test('a missed frame gives a lone kick its full hold without overriding a later empty tap', (t) => {
  for (const miss of [true, false]) {
    const { s, cast, draw, advance, pony } = contactStage(t);
    const wool = marchingSheep(s, STEP, 1);
    draw();
    advance('R');
    while (s.step < 11) advance();
    if (miss)
      assert.equal(
        advance('R').find((ev) => ev.type === 'kick')?.grade,
        'whiff',
      );
    while (s.step < 15) advance();
    draw();
    const point = cast.blows.point(wool.uid);
    if (!point) throw new Error('Lost a deferred hit');
    for (let i = 0; i < 5; i++) {
      if (i) {
        advance();
        draw();
      }
      const foot = shoeTip(pony, 1);
      const distance = Math.hypot(foot.x - point.x, foot.y - point.y);
      if (miss) assert.ok(distance > 1);
      else assert.ok(distance < 0.01);
    }
  }
});

void test('a hitch spanning two clean hits on opposite sides plants both shoes on the first visible frame', (t) => {
  const { s, cast, draw, advance, pony } = contactStage(t);
  const left = marchingSheep(s, STEP, -1);
  const right = marchingSheep(s, 22 * STEP, 1);
  draw();
  assert.equal(advance('L').find((ev) => ev.type === 'hit')?.uid, left.uid);
  while (s.step < 21) advance();
  assert.equal(advance('R').find((ev) => ev.type === 'hit')?.uid, right.uid);
  while (s.step < 24) advance();
  draw();
  assert.equal(pony.view.scale.x, -1);
  for (const victim of [left, right]) {
    const point = cast.blows.point(victim.uid);
    if (!point) throw new Error('Lost a deferred impact');
    const foot = shoeTip(pony, victim.side);
    assert.ok(Math.hypot(foot.x - point.x, foot.y - point.y) < 0.01);
  }
});
