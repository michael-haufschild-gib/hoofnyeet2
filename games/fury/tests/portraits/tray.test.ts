import assert from 'node:assert/strict';
import test from 'node:test';
import { RigView } from '../../../../packages/rig-pixi/src/index';
import { furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { PHASE_TIME, STEP } from '../../src/sim/tuning';
import type { PonyView } from '../../src/view/pony-view';
import { ponyRing } from '../rigs/pony-ring';

type Part = PonyView['view']['children'][number];

function visible(part: Part): unknown {
  const { label, x, y, scale, rotation, alpha, children } = part;
  return [
    label,
    x,
    y,
    scale.x,
    scale.y,
    rotation,
    alpha,
    children.filter((child) => child.visible).map(visible),
  ];
}

void test('a soaked crowned pony skips solved transforms behind the tray and gallops out with identical gear, face, springs and cues', (t) => {
  const s = createFury({ seed: 11 });
  s.phase = 'pick';
  s.perks = ['pinball', 'helmet', 'udder', 'coil', 'disco'];
  s.offer = ['teapot'];
  s.tally.style = 30;
  s.tally.kills = 45;
  s.meter.until = 3;
  const reference = ponyRing(t, s).pony;
  const covered = ponyRing(t, s).pony;
  const applied = t.mock.method(RigView.prototype, 'apply');
  const frame = (quiet: boolean, pick = false) => {
    furySim.step(s, pick ? [{ pick: 0 }] : [], []);
    furySim.step(s, [], []);
    reference.update(s, s.time, 2 * STEP, 0.75);
    covered.update(s, s.time, 2 * STEP, 0.75, null, quiet);
    assert.deepEqual(covered.heard, reference.heard);
  };
  for (let i = 0; i < Math.round(PHASE_TIME.clear * 60); i++) frame(false);
  const before = applied.mock.callCount();
  const held = covered.pose.world.slice();
  let beats = 0;
  for (let i = 0; i < 600; i++) {
    frame(true);
    beats += covered.heard.length;
  }
  assert.ok(beats >= 20);
  assert.equal(applied.mock.callCount() - before, 600);
  assert.deepEqual(covered.pose.world, held);
  assert.notDeepEqual(reference.pose.world, held);
  let sounds = 0;
  for (let i = 0; i < 60; i++) {
    frame(false, i === 0);
    sounds += reference.heard.length;
    assert.equal(s.phase, 'travel');
    assert.deepEqual(covered.pose, reference.pose);
    assert.deepEqual(covered.eye, reference.eye);
    if (i < 2 || i === 59)
      assert.deepEqual(visible(covered.view), visible(reference.view));
  }
  assert.ok(sounds >= 4);
  assert.deepEqual(visible(covered.shadow), visible(reference.shadow));
});
