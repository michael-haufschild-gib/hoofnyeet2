import assert from 'node:assert/strict';
import test from 'node:test';
import { POSE_STRIDE, slotAt } from '../../../../packages/rig/src/index';
import { shoeTip } from './shoe-tip';
import { STEP } from '../../src/sim/tuning';
import { marchingSheep } from '../combat/entrants';
import { ponyRing } from './pony-ring';
import { DETONATION_TICKS } from '../../src/sim/combat/detonation';

void test('mashing both ways through two somersaults keeps the same spin and lands on the purge tick', (t) => {
  const { state, pony, step, draw } = ponyRing(t);
  state.meter.detonationTick = state.step;
  const body = (pony.rig.boneIndex.get('body') ?? 0) * POSE_STRIDE;
  let spin = 0;
  let angle = 0;
  let high = 0;
  const faces = new Set<number | undefined>();
  const land: number[] = [];
  for (let i = 1; i <= DETONATION_TICKS; i++) {
    const events = i % 8 === 1 ? step(i % 16 === 1 ? 'L' : 'R') : step();
    if (events.some((ev) => ev.type === 'detonation' && ev.stage === 'land'))
      land.push(i);
    draw();
    const m = pony.pose.world;
    const turn = pony.view.scale.x * Math.atan2(m[body + 1] ?? 0, m[body] ?? 0);
    const delta = turn - angle;
    spin += Math.atan2(Math.sin(delta), Math.cos(delta));
    angle = turn;
    high = Math.max(high, -pony.bodyY);
    faces.add(pony.pose.attachment[slotAt(pony.rig, 'head')]);
  }
  assert.deepEqual(land, [110]);
  assert.ok(
    high > 199 && high < 261,
    'high enough to clear the crowd under the board',
  );
  assert.ok(Math.abs(Math.abs(spin) - 4 * Math.PI) < 0.43);
  assert.ok(pony.bodyY > -58);
  assert.ok(faces.size >= 4);
});

void test('a double kick at the top of a nuclear jump can still connect with both ground targets', (t) => {
  const { state, pony, step, draw } = ponyRing(t);
  state.meter.detonationTick = state.step;
  for (let i = 0; i < 57; i++) step();
  marchingSheep(state, STEP, 1);
  marchingSheep(state, STEP, -1);
  step('L', 'R');
  pony.strike(-1, -68, -42, state.time);
  pony.strike(1, 74, -58, state.time);
  draw();
  assert.ok(pony.bodyY < -199);
  const left = shoeTip(pony, -1);
  const right = shoeTip(pony, 1);
  assert.deepEqual(
    [left.x, left.y, right.x, right.y].map(Math.round),
    [-68, -42, 74, -58],
  );
  assert.ok(left.stretch < 1.25 && right.stretch < 1.25);
});
