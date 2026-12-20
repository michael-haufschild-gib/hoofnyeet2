import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { cueGo } from '../../../src/audio/entrances';
import { createFury } from '../../../src/sim/sim';
import type { Side } from '../../../src/sim/types/types';
import { STEP } from '../../../src/sim/tuning';
import { ponyRing } from '../pony-ring';
import { shoeTip } from '../shoe-tip';

function again(stop: number) {
  const seed = 11;
  const resume = { ...createFury({ seed }).checkpoint, stop, tries: 1 };
  return createFury({ seed, resume, retry: 'death' });
}

function rehearsal(t: TestContext, stop: number, gap: number) {
  const ring = ponyRing(t, again(stop));
  const until = (tick: number) => {
    while (ring.state.step < tick) {
      ring.step('L', 'R');
      if ((tick - ring.state.step) % gap === 0) ring.draw();
    }
  };
  return { ...ring, until };
}

function stamp(ring: ReturnType<typeof rehearsal>, tick: number, side: Side) {
  const { pony, draw, until } = ring;
  until(tick - 24);
  const sole = shoeTip(pony, side, true);
  assert.ok(sole.x > 60 && sole.y < -15, 'Lift before tick ' + tick);
  assert.ok(shoeTip(pony, side === 1 ? -1 : 1, true).y > -1.5);
  const held = pony.pose.world.slice();
  draw();
  assert.deepEqual(pony.pose.world, held);
  until(tick);
  for (const foot of [-1, 1] as const) {
    assert.ok(Math.abs(shoeTip(pony, foot, true).y) < 1);
    assert.ok(Math.abs(shoeTip(pony, foot).y) < 1);
  }
  assert.deepEqual(pony.heard, []);
  const eye = pony.eye?.y ?? 0;
  until(tick + 8);
  assert.ok((pony.eye?.y ?? 0) > eye + 1);
}

for (const [stop, gap, go, side] of [
  [0, 4, 504, -1],
  [28, 8, 426, 1],
] as const) {
  void test(`Again at stop ${stop + 1} stamps alternate forehooves on the three cues at ${120 / gap} Hz and gives GO to the player`, (t) => {
    const ring = rehearsal(t, stop, gap);
    const { state, pony, step, draw, until } = ring;
    assert.equal(state.goTick, go);
    const calls = cueGo(go, 0, go * STEP);
    assert.deepEqual(
      calls.map(({ cue }) => cue),
      ['hoof-three', 'hoof-two', 'hoof-one', 'last-bell'],
    );
    for (const { cue, atS } of calls) {
      if (cue === 'last-bell') continue;
      const paw = cue === 'hoof-two' ? -1 : 1;
      const tick = Math.round(atS / STEP);
      stamp(ring, tick, paw);
    }
    until(go);
    assert.deepEqual([state.phase, state.pony.whiffs], ['wave', 0]);
    step(side === 1 ? 'R' : 'L');
    draw();
    assert.deepEqual(
      [state.pony.lastKick.side, pony.view.scale.x],
      [side, -side],
    );
  });
}

void test('reduced motion keeps ordinary idle through the countdown and both modes return the same pose to the bell', (t) => {
  const state = again(0);
  const normal = ponyRing(t, state);
  const reduced = ponyRing(t, structuredClone(state));
  reduced.pony.motion = 'reduced';
  const idle = ponyRing(t, createFury({ seed: 11 }));
  for (let tick = 1; tick <= 504; tick++) {
    normal.step();
    reduced.step();
    if (tick % 8) continue;
    normal.draw();
    reduced.draw();
    idle.state.step = tick;
    idle.state.time = state.time;
    idle.draw();
    assert.deepEqual(reduced.pony.pose.local, idle.pony.pose.local);
    assert.deepEqual(reduced.pony.pose.attachment, idle.pony.pose.attachment);
    if (tick >= 480)
      assert.deepEqual(normal.pony.pose.world, reduced.pony.pose.world);
  }
});
