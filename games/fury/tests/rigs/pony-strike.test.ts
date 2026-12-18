import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { POSE_STRIDE, slotAt } from '../../../../packages/rig/src/index';
import { shoeTip } from './shoe-tip';
import { type FuryAction, furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryEvent } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import { PonyView } from '../../src/view/pony-view';
import type { StrikingHoof } from '../../src/view/pony/strike';
import { marchingSheep } from '../combat/entrants';
import { shaderCanvas } from '../support/shader-canvas';

function ring(t: TestContext) {
  shaderCanvas(t);
  const art = new FuryArt();
  const pony = new PonyView(art);
  const state = createFury({ seed: 11 });
  state.phase = 'wave';
  marchingSheep(state, 10, -1);
  let previous = 0;
  const step = (...actions: FuryAction[]) => {
    const events: FuryEvent[] = [];
    furySim.step(state, actions, events);
    for (const ev of events)
      if (ev.type === 'kick' || ev.type === 'super') pony.kick(state, ev);
    return events;
  };
  const draw = () => {
    pony.update(state, state.time, state.time - previous, 1);
    previous = state.time;
  };
  t.after(() => {
    pony.view.destroy({ children: true });
    pony.shadow.destroy({ context: true });
    art.dispose();
  });
  draw();
  return { pony, state, step, draw };
}

void test('the first legal Yeet reaches the compressed wiener on its input tick without stretching the shoe', (t) => {
  const { pony, state, step, draw } = ring(t);
  marchingSheep(state, STEP + 0.16, 1).actor = 'wiener';
  const events = step('R');
  assert.equal(events.find((ev) => ev.type === 'kick')?.grade, 'good');
  // Exercise a boosted aim beyond ordinary range independently of eligibility.
  const x = 174.1;
  const y = -46.11;
  pony.strike(1, x, y, state.time);
  draw();
  const sole = shoeTip(pony, 1);
  assert.deepEqual([Math.round(sole.x), Math.round(sole.y)], [174, -46]);
  assert.ok(sole.stretch <= 1.25);
});

void test('a close split keeps the trailing pair of shoes behind both contact points through the hit', (t) => {
  const { pony, state, step, draw } = ring(t);
  marchingSheep(state, STEP, 1);
  marchingSheep(state, STEP, -1);
  step('L', 'R');
  pony.strike(-1, -63, -32, state.time);
  pony.strike(1, 65, -34, state.time);
  const tips = [];
  let offset = 0;
  for (let tick = 0; tick <= 6; tick++) {
    if (tick) step();
    draw();
    tips.push(Math.round(shoeTip(pony, 1).x));
    offset = Math.max(
      offset,
      shoeTip(pony, 1, true).x - 65,
      -63 - shoeTip(pony, -1, true).x,
    );
  }
  assert.deepEqual(tips, [65, 65, 65, 65, 65, 65, 65]);
  assert.equal(offset, 0);
});

void test('a steep Yeet keeps the extended shin on the hind hip with the head clear on the other end', (t) => {
  const { pony, state, step, draw } = ring(t);
  const { rig, pose } = pony;
  const slot = pony.view.getChildByLabel(rig.id)?.getChildByLabel('backLeg2');
  const mesh = slot?.children.find(isShin);
  if (!mesh) throw new Error('Missing shin');
  marchingSheep(state, STEP, 1);
  step('R');
  pony.strike(1, 55, -193, state.time);
  draw();
  const hip = pony.hip(1);
  slot?.updateLocalTransform();
  const top = slot?.localTransform.apply({
    x: mesh.vertices[4] ?? 0,
    y: ((mesh.vertices[5] ?? 0) + (mesh.vertices[7] ?? 0)) / 2,
  });
  if (!top) throw new Error('Missing leg');
  assert.equal(mesh.visible, true);
  assert.ok(Math.hypot(top.x - hip.x, top.y - hip.y) < 1e-4);
  const head = rig.slotBone[slotAt(rig, 'head')] ?? 0;
  assert.equal(pony.view.scale.x, -1);
  assert.ok(
    (pose.world[head * POSE_STRIDE + 4] ?? 0) * pony.view.scale.x < -20,
  );
  assert.equal(Math.round(shoeTip(pony, 1).y), -193);
});

void test('both shoes follow separate moving contact points for six ticks at 30, 60 and 120 Hz even across a spinning split', (t) => {
  for (const period of [4, 2, 1]) {
    const { pony, state, step, draw } = ring(t);
    marchingSheep(state, 0.15, 1);
    marchingSheep(state, STEP, -1);
    const hits = step('L', 'R').filter((ev) => ev.type === 'hit');
    assert.equal(hits.length, 2);
    const at = state.time;
    pony.flourish('spin', 0.28);
    let worst = 0;
    let tall = 0;
    let last = -1;
    for (let tick = 0; tick <= 6; tick++) {
      if (tick > 0) step();
      if (tick % period && tick !== 6) continue;
      const x = 380 - 2 * tick;
      const y = -250 + 4 * tick;
      pony.strike(1, x, y, at);
      pony.strike(-1, -62, -72, at);
      draw();
      const front = shoeTip(pony, 1);
      const rear = shoeTip(pony, -1);
      worst = Math.max(
        worst,
        Math.hypot(front.x - x, front.y - y),
        Math.hypot(rear.x + 62, rear.y + 72),
      );
      tall = Math.max(tall, front.stretch, rear.stretch);
      last = tick;
    }
    assert.equal(last, 6);
    assert.ok(worst < 1e-7);
    assert.ok(tall <= 1.25);
    assert.ok(Math.abs(pony.hip(1).x) < 80);
  }
});

void test('a retargeted high strike gives the foreground shoe back to its stance and leaves the death launch channels alone', (t) => {
  const miss = ring(t);
  const hit = ring(t);
  for (const fighter of [miss, hit]) {
    marchingSheep(fighter.state, STEP, 1);
    marchingSheep(fighter.state, STEP, -1);
    fighter.step('R', 'L');
  }
  const { pony, state, step, draw } = hit;
  const at = state.time;
  const raised: string[] = [];
  const arc = [];
  for (let n = 0; n <= 16; n++) {
    if (n > 0) {
      step();
      miss.step();
    }
    if (n <= 6) pony.strike(1, 53, -149, at);
    if (n === 6) pony.strike(1, 78, -103, at - STEP);
    draw();
    miss.draw();
    const slot = pony.pose.order.at(-1) ?? -1;
    if ([0, 6, 16].includes(n)) {
      raised.push(pony.rig.slots[slot] ?? '');
      const sole = shoeTip(pony, 1);
      arc.push([Math.round(sole.x), Math.round(sole.y)]);
    }
    assert.deepEqual(pony.pose.local, miss.pony.pose.local);
    assert.deepEqual(pony.hip(1), miss.pony.hip(1));
  }
  assert.deepEqual(raised, ['backLeg1', 'backLeg1', 'head']);
  assert.deepEqual(arc.slice(0, 2), [
    [53, -149],
    [53, -149],
  ]);
  assert.deepEqual(pony.pose.world, miss.pony.pose.world);
  assert.deepEqual(pony.pose.attachment, miss.pony.pose.attachment);
});

void test('a fresh tap interrupts only its own returning shoe before the next missed kick', (t) => {
  const { pony, state, step, draw } = ring(t);
  marchingSheep(state, STEP, -1);
  step('L');
  const first = state.time;
  pony.strike(-1, -360, -100, first);
  draw();
  while (state.step < 7) step();
  marchingSheep(state, state.time + STEP, 1);
  step('R');
  pony.strike(1, 175, -66, state.time);
  while (state.step < 10) step();
  const next = step('L').find((ev) => ev.type === 'kick');
  pony.strike(-1, -357, -90, first);
  draw();
  assert.equal(next?.grade, 'whiff');
  assert.ok(Math.abs(shoeTip(pony, -1).x) < 115);
  assert.equal(Math.round(shoeTip(pony, 1).x), 175);
});

void test('a second rapid Yeet lands without resetting the held expression or snapping the neck back', (t) => {
  const bare = ring(t);
  const hit = ring(t);
  const { pony } = hit;
  const head = slotAt(pony.rig, 'head');
  const x = (pony.rig.slotBone[head] ?? 0) * POSE_STRIDE + 4;
  const shifts = [];
  const faces = new Set<string>();
  for (let tick = 0; tick <= 9; tick++) {
    for (const fighter of [bare, hit]) {
      const { state, step, draw } = fighter;
      if (tick === 0 || tick === 9) {
        marchingSheep(state, state.time + STEP, 1);
        const kick = step('R').find((ev) => ev.type === 'kick');
        assert.equal(kick?.grade, 'perfect');
        if (fighter === hit)
          pony.strike(
            1,
            tick === 0 ? 66 : 123,
            tick === 0 ? -114 : -61,
            state.time,
          );
      } else step();
      draw();
    }
    faces.add(pony.rig.attachments[pony.pose.attachment[head] ?? -1] ?? '');
    shifts.push((bare.pony.pose.world[x] ?? 0) - (pony.pose.world[x] ?? 0));
  }
  assert.deepEqual([...faces], ['face:grin']);
  assert.equal(pony.view.scale.x, -1);
  assert.equal(shifts[8], 0);
  assert.ok(Math.abs((shifts[9] ?? 0) - (shifts[8] ?? 0)) < 5);
});

void test('a steep sky buck swings back around the hip through a half turn instead of flipping the shoe in one tick', (t) => {
  for (const y of [-250, -207, -185, -157]) {
    const { pony, state, step, draw } = ring(t);
    const bone = pony.rig.boneIndex.get('backLeg2') ?? 0;
    const at = bone * POSE_STRIDE;
    const enemy = marchingSheep(state, STEP, -1);
    enemy.path = { type: 'swoop' };
    step('L');
    pony.strike(-1, -50, y, state.time);
    let worst = 0;
    let before = 0;
    for (let tick = 0; tick <= 16; tick++) {
      if (tick) step();
      draw();
      const w = pony.pose.world;
      const angle = Math.atan2(w[at + 1] ?? 0, w[at] ?? 0);
      if (tick) worst = Math.max(worst, Math.acos(Math.cos(angle - before)));
      before = angle;
    }
    assert.ok(worst < Math.PI / 2, `Y=${y}, turn=${worst}`);
  }
});

function isShin(
  part: PonyView['view']['children'][number],
): part is StrikingHoof['view'] {
  return part.label === 'pony:shin' && 'geometry' in part;
}

void test('a long hoof reuses one batchable shin through a coat change and frees its buffers with the pony', (t) => {
  const { pony, state, step, draw } = ring(t);
  const rig = pony.view.getChildByLabel(pony.rig.id);
  const slot = rig?.getChildByLabel('backLeg2');
  const mesh = slot?.children.find(isShin);
  if (!mesh) throw new Error('Missing shin');
  const wear = [];
  for (const stop of [0, 3, 6, 9]) {
    state.stop = stop;
    step();
    pony.strike(-1, -288, -201, state.time);
    draw();
    const shoe = slot?.getChildByLabel('straightLeg');
    const last = slot?.children.at(-1);
    wear.push(
      mesh.visible &&
        last === mesh &&
        !!shoe &&
        'texture' in shoe &&
        mesh.texture === shoe.texture,
    );
  }
  const buffers = [...mesh.geometry.buffers];
  assert.deepEqual(wear, [true, true, true, true]);
  assert.deepEqual(
    [mesh.batched, ...buffers.map((b) => b.destroyed)],
    [true, false, false, false],
  );
  pony.view.destroy({ children: true });
  assert.deepEqual(
    [mesh.destroyed, ...buffers.map((b) => b.destroyed)],
    [true, true, true, true],
  );
});

void test('mashing empty air before the first wave leaves Buttercup dizzy with two eyes and no bruises until she takes real damage', (t) => {
  const { pony, state, draw, step } = ring(t);
  const head = slotAt(pony.rig, 'head');
  const face = () => pony.rig.attachments[pony.pose.attachment[head] ?? -1];
  const faces = new Set<string | undefined>();
  for (let tick = 1; tick <= 360; tick++) {
    if (tick === 150 || tick === 182) step('R');
    else if (tick === 166) step('L');
    else step();
    draw();
    faces.add(face());
  }
  assert.equal(state.pony.whiffs, 3);
  assert.equal(state.tally.hurts, 0);
  assert.equal(state.pony.hearts, state.pony.maxHearts);
  assert.equal(faces.has('face:spring'), false);
  assert.equal(faces.has('face:singed'), false);
  assert.equal(face(), 'face:spiral');
  state.pony.hearts = 1;
  draw();
  assert.equal(face(), 'face:spring');
  state.pony.hearts = state.pony.maxHearts;
  draw();
  assert.equal(face(), 'face:spiral');
});

void test('alternating taps turn Buttercup away immediately and leave both front feet on the bracing end', (t) => {
  const { pony, step, draw } = ring(t);
  const head = (pony.rig.boneIndex.get('head') ?? 0) * POSE_STRIDE + 4;
  const rear = (pony.rig.boneIndex.get('backLeg2') ?? 0) * POSE_STRIDE;
  for (const side of [1, -1, 1, -1, 1] as const) {
    const events = step(side === 1 ? 'R' : 'L');
    assert.equal(events.find((ev) => ev.type === 'kick')?.side, side);
    draw();
    const w = pony.pose.world;
    const face = pony.view.scale.x;
    assert.equal(face, -side);
    assert.ok((w[head] ?? 0) * face * side < -20);
    const toe = (w[rear + 4] ?? 0) + (w[rear] ?? 0) * 51;
    assert.ok(toe * face * side > 80);
    for (let tick = 1; tick < 10; tick++) {
      step();
      draw();
      assert.equal(pony.view.scale.x, -side);
    }
  }
});
