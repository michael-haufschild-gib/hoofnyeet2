import assert from 'node:assert/strict';
import test from 'node:test';
import { LEGACY_MAX_DT } from '../../../../packages/host/src/index';
import { channelAt } from '../../../../packages/rig/src/index';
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

void test('a finishing Riverdance turns every pair of steps and settles after 156 ticks even across irregular 12 to 30 Hz draws', (t) => {
  for (const side of [-1, 1] as const) {
    const { pony, state, step } = ponyRing(t);
    const other = side === 1 ? -1 : 1;
    while (state.step < (side === -1 ? 35 : 75)) step();
    state.phase = 'boss';
    state.tape = [other, side, other, side, other, side, other];
    const target = marchingSheep(state, state.time + STEP, side);
    target.kind = 'boss';
    target.actor = 'jaws';
    target.hp = 4;
    target.path = { type: 'lunge', d: 234, span: 0.72 };
    const events = step(side === -1 ? 'L' : 'R');
    const trick = events.find((ev) => ev.type === 'trick');
    assert.equal(trick?.id, 'riverdance');
    assert.equal(events.find((ev) => ev.type === 'phase')?.phase, 'clear');
    const start = state.step;
    pony.flourish('dance', 1.3, start);
    const faces: [number, number][] = [];
    for (const age of [
      0, 10, 18, 26, 31, 38, 42, 52, 60, 70, 79, 84, 94, 102, 111, 119, 124,
      134, 143, 149, 155, 159, 169, 179, 189, 199, 209, 219, 229, 239, 249,
    ]) {
      const ticks = start + age - state.step;
      for (let i = 0; i < ticks; i++) step();
      pony.update(state, state.time, Math.min(LEGACY_MAX_DT, ticks * STEP), 1);
      const face = pony.view.scale.x;
      if (face !== faces.at(-1)?.[1]) faces.push([age, face]);
      if (age === 52) {
        const held = pony.pose.world.slice();
        pony.update(state, state.time, 0, 1);
        assert.deepEqual(pony.pose.world, held);
        assert.equal(pony.view.scale.x, side);
      }
    }
    assert.deepEqual(faces, [
      [0, other],
      [42, side],
      [84, other],
      [124, side],
      [159, other],
    ]);
  }
});

void test('a fresh uppercut during the jig turns immediately and pins a high heel through a missed draw and a counter tap', (t) => {
  const { s, cast, draw, advance, pony } = contactStage(t);
  marchingSheep(s, STEP, -1);
  advance('L');
  pony.flourish('dance', 1.3, s.step);
  while (s.step < 52) advance();
  const bird = marchingSheep(s, s.time + 0.16, -1);
  bird.kind = 'flyer';
  bird.path = { type: 'swoop' };
  draw();
  assert.equal(pony.view.scale.x, -1);
  const before = structuredClone(s);
  pony.update(s, s.time, 0, 1, -1);
  assert.equal(pony.view.scale.x, 1);
  assert.deepEqual(s, before);
  assert.equal(advance('L').find((ev) => ev.type === 'hit')?.uid, bird.uid);
  for (let i = 0; i < 9; i++) advance();
  draw();
  assert.equal(pony.view.scale.x, 1);
  for (let i = 0; i <= 5; i++) {
    if (i === 1) advance('R');
    else if (i) advance();
    draw();
    assert.equal(pony.view.scale.x, i === 0 ? 1 : -1);
    const foot = shoeTip(pony, -1);
    const target = cast.blows.point(bird.uid);
    assert.ok(target && target.y < -70);
    assert.ok(Math.hypot(foot.x - target.x, foot.y - target.y) < 0.01);
  }
});

void test('a Hoofnado crosses one full turn on tick 42 and releases both hind shoes by tick 84 on long frames', (t) => {
  const spin = ponyRing(t);
  const bare = ponyRing(t);
  const joint = channelAt(spin.pony.rig, 'body', 'rotate');
  spin.pony.flourish('spin', 0.7, spin.state.step);
  for (const ticks of [8, 4, 10, 5, 6, 9, 8, 4, 10, 5, 6, 9]) {
    for (const { pony, state, step } of [bare, spin]) {
      for (let n = 0; n < ticks; n++) step();
      pony.update(state, state.time, Math.min(LEGACY_MAX_DT, ticks * STEP), 1);
    }
    if (spin.state.step === 42) {
      const delta =
        (spin.pony.pose.local[joint] ?? 0) - (bare.pony.pose.local[joint] ?? 0);
      assert.ok(Math.abs(delta - 2 * Math.PI) < 0.001);
    }
  }
  assert.equal(spin.state.step, 84);
  assert.deepEqual(spin.pony.pose.world, bare.pony.pose.world);
});

void test('a Napalm overlap ending three ticks before the next Riverdance pair waits for a full turn', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  state.tally.hits = 120;
  state.tally.lastSpecial = { atHit: 100, uses: 5 };
  step('S');
  assert.equal(state.meter.special?.id, 'napalm');
  while (state.step < 85) step();
  state.tape = [1, -1, 1, -1, 1, -1, 1];
  marchingSheep(state, state.time + STEP, -1);
  const events = step('L');
  assert.equal(
    events.find((event) => event.type === 'trick')?.id,
    'riverdance',
  );
  const start = state.step;
  pony.flourish('dance', 1.3, start);
  const faces = [];
  for (const age of [76, 77, 79, 80, 119, 120, 155, 156]) {
    while (state.step < start + age) step();
    draw();
    faces.push(pony.view.scale.x);
    assert.equal(state.meter.special?.id, age === 76 ? 'napalm' : undefined);
  }
  assert.deepEqual(faces, [1, 1, 1, 1, 1, -1, -1, 1]);
});

void test('a reversal nine ticks after knockout turns immediately without peeling the winning heel off the moving boss', (t) => {
  for (const side of [-1, 1] as const) {
    const { s, cast, pony, draw, advance } = contactStage(t);
    s.phase = 'boss';
    s.stop = 23;
    s.enemies.length = 0;
    const boss = marchingSheep(s, STEP, side);
    boss.kind = 'boss';
    boss.actor = 'blueSun';
    boss.path = { type: 'lunge', d: 234, span: 0.72 };
    draw(290);
    advance(side === 1 ? 'R' : 'L');
    assert.equal(s.phase, 'clear');
    const path = [];
    for (let i = 0; i <= 12; i++) {
      if (i === 9) advance(side === 1 ? 'L' : 'R');
      else if (i) advance();
      draw(290);
      assert.equal(pony.view.scale.x, i < 9 ? -side : side);
      const hit = cast.blows.point(boss.uid);
      if (!hit) assert.fail('lost final contact ' + i);
      const tip = shoeTip(pony, side);
      assert.ok(
        Math.hypot(tip.x - hit.x, tip.y - hit.y) < 0.01,
        'toe drift at +' + i,
      );
      if (i >= 9) path.push(tip.x);
    }
    assert.equal(new Set(path).size, 4);
    const edge = shoeTip(pony, side);
    advance();
    draw(290);
    assert.equal(cast.blows.held(boss.uid), false);
    const free = shoeTip(pony, side);
    const release = Math.hypot(free.x - edge.x, free.y - edge.y);
    assert.ok(release > 0.1 && release < 16);
    for (let i = 0; i < 10; i++) advance();
    draw(290);
    assert.ok(
      Math.hypot(
        shoeTip(pony, side).x - edge.x,
        shoeTip(pony, side).y - edge.y,
      ) > 32,
    );
  }
});
