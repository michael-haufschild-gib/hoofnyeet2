import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { stepGadgets } from '../../src/sim/gear/gadgets';
import { modsFor } from '../../src/sim/gear/perks';
import { STEP } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { laneDepth } from '../../src/view/players/runway';
import { marchingSheep } from '../combat/entrants';
import { strikeStage } from './strike-stage';

function broadside(t: TestContext, side: Side, pair = true) {
  const { state, render, effects, cast } = strikeStage(t);
  state.perks = ['sheepish', 'rubber'];
  state.mods = modsFor(state.perks);
  state.gadgets = [{ id: 'sheepish', level: 1, next: state.time }];
  marchingSheep(state, state.time + 0.74, side);
  if (pair) marchingSheep(state, state.time + 1.065, side);
  stepGadgets(state);
  const shot = state.missiles[0];
  if (!shot) assert.fail('No live Sheep Cannon shot');
  const target = marchingSheep(state, state.time + 0.58, side === 1 ? -1 : 1);
  const advance = (ticks: number) => {
    for (let n = 0; n < ticks; n++) stepMissiles(state);
    render(ticks * STEP);
  };
  advance(0);
  const body = effects.view.getChildByLabel('sheep');
  if (!body) assert.fail('Missing sheep');
  return { state, advance, body, target, shot, cast, effects };
}

for (const side of [-1, 1] as const) {
  void test(`Sheep Cannon on side ${side} vaults from its second collision and reaches the first possible return hit`, (t) => {
    const { state, advance, body, target, shot, cast, effects } = broadside(
      t,
      side,
    );
    advance(16);
    const size = body.scale.y;
    advance(4);
    const back = state.missiles[0];
    if (!back) assert.fail('Rubber Bones did not return the sheep');
    assert.deepEqual(
      [back.uid, back.bounced, back.d, back.chain],
      [shot.uid, true, 60, 2],
    );
    assert.equal(shot.d, 310);
    assert.equal(body.x, side * (310 - laneDepth(290, 310)));
    assert.equal(body.scale.y, size);
    advance(6);
    const apex = [body.x, body.y, body.rotation] as const;
    assert.ok(Math.abs(body.x) < 55);
    assert.ok(body.y < -150);
    advance(0);
    assert.deepEqual([body.x, body.y, body.rotation], apex);
    cast.motion = 'reduced';
    advance(0);
    assert.deepEqual([body.x, body.y], apex.slice(0, 2));
    assert.ok(Math.abs(body.rotation) < 0.4);
    assert.ok(Math.abs(body.rotation - apex[2]) > 1);
    advance(6);
    assert.equal(back.d, 210);
    assert.equal(back.chain, 3);
    assert.equal(state.enemies.includes(target), false);
    assert.ok(Math.abs(body.x + side * (210 - laneDepth(290, 210))) < 0.001);
    assert.equal(body.scale.y, size);
    assert.equal(effects.view.getChildrenByLabel('sheep').length, 1);
    effects.clear();
    assert.equal(body.visible, false);
  });
}

void test('a Sheep Cannon shot reaching the end of its lane keeps its passenger through the return and parks once', (t) => {
  const { shot, advance, body, state } = broadside(t, 1, false);
  advance(47);
  assert.equal(shot.d, 647.5);
  assert.equal(body.alpha, 1);
  advance(1);
  assert.equal(state.missiles[0]?.bounced, true);
  assert.ok(body.x > 290);
  advance(6);
  assert.ok(body.x > 0 && body.x < 140);
  advance(18);
  assert.equal(state.missiles.length, 0);
  assert.equal(body.visible, false);
});

void test('a cannon without Rubber Bones keeps its ordinary fade and leaves no second sheep', (t) => {
  const { state, advance, body } = broadside(t, -1, false);
  state.mods.rubber = false;
  advance(47);
  assert.equal(body.alpha, 7.5 / 68);
  advance(1);
  assert.equal(state.missiles.length, 0);
  assert.equal(body.visible, false);
});
