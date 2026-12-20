import assert from 'node:assert/strict';
import test from 'node:test';
import { channelAt, slotAt } from '../../../../packages/rig/src/index';
import { GUARD_TICKS } from '../../src/sim/combat/special';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import {
  FOOT_ENDS,
  FOOT_STARTS,
  type FootMark,
} from '../../src/sim/types/footwork';
import type { FuryState } from '../../src/sim/types/types';
import type { PonyView } from '../../src/view/pony-view';
import { CONTACT_LANE } from '../../src/view/pony/strike';
import { ponyRing } from '../rigs/pony-ring';
import { shoeTip } from '../rigs/shoe-tip';

function face(pony: PonyView) {
  const slot = slotAt(pony.rig, 'head');
  return pony.rig.attachments[pony.pose.attachment[slot] ?? -1];
}

function stage(
  s: FuryState,
  pony: PonyView,
  mark: FootMark,
  tick: number,
  drill: boolean,
) {
  s.time = tick * STEP;
  s.step = tick;
  s.pony.aim = mark.side === 1 ? -1 : 1;
  delete s.meter.guard;
  delete s.meter.special;
  const { ticks } = commandShow(mark.code);
  if (drill) pony.perform(mark, s.time);
  else if (tick < ticks)
    s.meter.special = {
      id: 'quake',
      startTick: 0,
      caught: [],
      atHit: 0,
      footwork: mark,
    };
  else
    s.meter.guard = {
      untilTick: ticks + GUARD_TICKS,
      atHit: 0,
      footwork: mark,
    };
  pony.update(s, s.time, 0, 1, drill ? s.pony.aim : null);
}

void test('fifty commands give the same face and body accent in the arena and a reversed drill at every strike', (t) => {
  const live = ponyRing(t),
    practice = ponyRing(t);
  const tip = channelAt(live.pony.rig, 'body', 'rotate');
  const tags = new Set<string>();
  const endings = new Set<string>();
  let count = 0;
  for (const family of FOOT_STARTS)
    for (const end of FOOT_ENDS) {
      const code = `${family}.${end}` as const;
      const labels = [];
      for (const { tick } of commandShow(code).strikes) {
        stage(live.state, live.pony, { code, side: -1 }, tick, false);
        stage(practice.state, practice.pony, { code, side: 1 }, tick, true);
        const a = live.pony,
          b = practice.pony;
        assert.equal(a.view.zIndex, CONTACT_LANE, code);
        assert.deepEqual([a.view.scale.x, b.view.scale.x], [1, -1], code);
        assert.deepEqual(
          [face(a), a.pose.local[tip], a.bodyX],
          [face(b), b.pose.local[tip], -b.bodyX],
          code,
        );
        labels.push(face(a), a.pose.local[tip]);
        count++;
      }
      tags.add(labels.join(' '));
      endings.add(
        [face(live.pony), live.pony.pose.local[tip], live.pony.bodyX].join(' '),
      );
    }
  assert.equal(count, 141);
  assert.equal(tags.size, 50);
  assert.equal(endings.size, 50);
});

void test('the opening clears helmets and the first fresh kick gives the recovery lane back to the crowd', (t) => {
  const { state, pony, step, draw } = ponyRing(t);
  const mark = { code: 'LLRR.LLR', side: -1 } as const;
  stage(state, pony, mark, 0, false);
  assert.equal(pony.view.zIndex, CONTACT_LANE);
  stage(state, pony, mark, commandShow(mark.code).ticks + 10, false);
  assert.equal(pony.view.zIndex, CONTACT_LANE);
  step('R');
  draw();
  assert.equal(pony.view.zIndex, 7);
});

void test('the belt, lawyer strap and tent rope stay in a raised shoe through the pull on both sides', (t) => {
  const { state, pony } = ponyRing(t);
  const grips = [
    ['LLXRR.RX', 99, 196],
    ['LLXRR.LL', 41, 188],
    ['LLRRX.LLR', 19, 125],
  ] as const;
  for (const side of [-1, 1] as const)
    for (const [code, start, end] of grips)
      for (let tick = start; tick <= end; tick += 3) {
        stage(state, pony, { code, side }, tick, false);
        const tip = shoeTip(pony, side === 1 ? -1 : 1, true);
        const support = shoeTip(pony, side);
        assert.ok(Math.abs(support.y) < 2);
        const distance = Math.hypot(tip.x + side * 34, tip.y + 47);
        assert.ok(distance < 2, `${code} ${tick} drifted ${distance}`);
      }
});

void test('new taps turn on the input frame and both soles land even under the gunner', (t) => {
  const { state, pony } = ponyRing(t);
  stage(state, pony, { code: 'LLXRR.RX', side: -1 }, 142, false);
  const before = structuredClone(state);
  for (const side of [-1, 1] as const) {
    pony.kick(state, { type: 'kick', side, d: 103, y: 50, grade: 'good' });
    pony.strike(side, side * 103, -50, state.time);
    pony.update(state, state.time, 0, 1, side);
    assert.equal(pony.view.scale.x, -side);
    assert.equal(pony.view.zIndex, CONTACT_LANE + 1);
  }
  for (const side of [-1, 1] as const) {
    const tip = shoeTip(pony, side);
    assert.deepEqual([Math.round(tip.x), Math.round(tip.y)], [side * 103, -50]);
  }
  assert.deepEqual(state, before);
});

void test('skipping a rehearsal or drawing past a long release hands the next regular special its own face and limbs', (t) => {
  const a = ponyRing(t),
    b = ponyRing(t);
  const mark = { code: 'LRXRR.RX', side: 1 } as const;
  stage(a.state, a.pony, mark, 263, true);
  stage(b.state, b.pony, mark, 263, false);
  assert.equal(face(a.pony), 'face:skull');
  a.pony.perform(null, 0);
  for (const { state, pony } of [a, b]) {
    state.meter.special = { id: 'dung', atHit: 0, caught: [], startTick: 264 };
    state.step = 275;
    state.time = 275 * STEP;
    pony.update(state, state.time, 0, 1);
    assert.equal(pony.view.zIndex, 7);
  }
  assert.notEqual(face(a.pony), 'face:skull');
  assert.deepEqual(a.pony.pose.local, b.pony.pose.local);
});

void test('a delayed draw in covered recovery matches the drill and relinquishes the rig before the guard expires', (t) => {
  const live = ponyRing(t),
    drill = ponyRing(t);
  const mark = { code: 'LLRR.LLR', side: -1 } as const;
  const { ticks } = commandShow(mark.code);
  stage(live.state, live.pony, mark, ticks + 22, false);
  stage(drill.state, drill.pony, mark, ticks + 22, true);
  assert.equal(live.pony.view.zIndex, CONTACT_LANE);
  assert.equal(face(live.pony), 'face:grin');
  assert.equal(face(drill.pony), face(live.pony));
  assert.equal(live.pony.bodyX, drill.pony.bodyX);
  stage(live.state, live.pony, mark, ticks + 50, false);
  assert.equal(live.pony.view.zIndex, 7);
  assert.equal(live.pony.view.scale.x, -1);
  assert.ok(Math.abs(live.pony.bodyX) < 2);
});

function attack(ring: ReturnType<typeof ponyRing>, tick: number, side: -1 | 1) {
  const { pony, state } = ring;
  const impact = tick * STEP;
  state.step = tick;
  state.time = impact;
  state.pony.aim = side;
  state.pony.aimedAt = impact;
  state.pony.lastKick = { at: impact, side, y: 50, grade: 'good' };
  pony.kick(state, { type: 'kick', side, d: 103, y: 50, grade: 'good' });
  pony.strike(side, side * 103, -50, impact);
  pony.update(state, impact, 0, 1, side);
  const sole = shoeTip(pony, side);
  assert.deepEqual([Math.round(sole.x), Math.round(sole.y)], [side * 103, -50]);
  state.step += 7;
  state.time = state.step * STEP;
  pony.update(state, state.time, 7 * STEP, 1);
  assert.equal(pony.view.scale.x, -side);
  return (['x', 'y', 'rotate'] as const).map(
    (channel) => pony.pose.local[channelAt(pony.rig, 'body', channel)],
  );
}

void test('every moving POWER gives a new kick its normal weight shift and turn while the original prop is landing', (t) => {
  const live = ponyRing(t);
  const free = ponyRing(t);
  let tick = 0;
  for (const family of FOOT_STARTS)
    for (const end of FOOT_ENDS) {
      const code = `${family}.${end}` as const;
      const last = commandShow(code).ticks - 1;
      for (const side of [-1, 1] as const) {
        tick += 400;
        live.state.meter.special = {
          footwork: { code, side: side === -1 ? 1 : -1 },
          id: 'quake',
          atHit: 0,
          startTick: tick,
          caught: [],
        };
        const contact = tick + last - 7;
        const expected = attack(free, contact, side);
        const drawn = attack(live, contact, side);
        assert.deepEqual(drawn, expected, code + ' turn ' + side);
      }
    }
});
