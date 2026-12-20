import assert from 'node:assert/strict';
import test from 'node:test';
import { Runner, stateHash } from '../../../packages/core/src/index.ts';
import { ManualClock } from '../../../packages/testkit/src/index.ts';
import {
  BLIND_HANDS,
  blindPresses,
} from '../../../games/fury/scripts/players/hands.mjs';
import {
  blindActions,
  blindEdges,
  blindEntries,
  blindTrials,
  playBlind,
} from '../../../games/fury/scripts/players/blind.mjs';
import { furySim } from '../../../games/fury/src/sim/def.ts';

function verifyFinger(style, hit, prev) {
  const { slot, pad, at, received, holdMs } = hit;
  assert.ok(holdMs >= 50 && holdMs <= 83);
  if (!style.keyboard) assert.equal(slot, pad === 'P' || pad === 'L' ? 0 : 1);
  if (!prev) return;
  assert.ok(prev.received + prev.holdMs < received);
  const gap = pad === prev.pad ? style.minRepeatMs : style.minTravelMs;
  assert.ok(at - prev.at >= gap - 0.00001);
}

function timings(style) {
  const downs = blindPresses(style, 3);
  const previous = [];
  let last = 0;
  let minimum = 1000;
  let pairs = 0;
  const gaps = [];
  for (const hit of downs) {
    const { at, paired, slot } = hit;
    verifyFinger(style, hit, previous[slot]);
    if (paired) pairs++;
    else {
      minimum = Math.min(minimum, at - last);
      gaps.push(at - last);
    }
    previous[slot] = hit;
    last = at;
  }
  return { minimum, pairs, gaps };
}

void test('blind recordings lift their fingers, charge both thumbs for a chord and never hide a late press', () => {
  for (const style of Object.values(BLIND_HANDS)) {
    const { minimum, gaps } = timings(style);
    assert.ok(minimum >= style.floorMs - 0.00001);
    assert.ok(gaps.some((gap) => gap > 200 && gap < 450));
  }
  assert.ok(timings(BLIND_HANDS.touring).pairs > 30);
  assert.equal(timings(BLIND_HANDS.frantic).pairs, 0);
  assert.ok(timings(BLIND_HANDS.peak50).minimum < 65);
  assert.throws(
    () => blindPresses({ ...BLIND_HANDS.thumbs, floorMs: 49 }, 0),
    /at least 50 ms/,
  );
});

function hit(pad, slot, received) {
  return { pad, slot, received, holdMs: 60 };
}

void test('blind input distinguishes both sides of the 33 and 200 ms limits even inside one tick', () => {
  const pair = (at) => blindActions([hit('P', 0, 100), hit('S', 1, at)]);
  assert.deepEqual(pair(133)[16], {
    downs: 1,
    actions: [{ key: 'S', held: 'P' }],
  });
  assert.deepEqual(pair(133.1)[16], { downs: 1, actions: ['sDown'] });
  const solo = (at) => blindActions([hit('R', 1, 101), hit('P', 0, at)]);
  assert.deepEqual(solo(301)[37], { downs: 1, actions: ['P'] });
  assert.deepEqual(solo(301.01)[37], { downs: 1, actions: ['cancel', 'P'] });
  assert.deepEqual(pair(133)[24], { downs: 0, actions: ['sUp'] });
});

function replayAt(hz, entry, downs, end) {
  const s = furySim.create(structuredClone(entry), []);
  const clock = new ManualClock();
  const run = new Runner(furySim, s, { clock, stall: 'play-on' });
  const edges = blindEdges(downs);
  let i = 0;
  const finish = ((end + 0.25) * 1000) / furySim.hz;
  for (let frame = 1; clock.ms < finish; frame++) {
    clock.ms = Math.min(finish, (frame * 1000) / hz);
    while (edges[i]?.at <= clock.ms) {
      const { at, actions } = edges[i++];
      for (const action of actions) run.input(action, at);
    }
    run.frame(() => {});
  }
  assert.equal(run.dropped, 0);
  assert.equal(s.step, end);
  return stateHash(s);
}

void test('one fixed level 129 tape reaches the same state through a real Runner at 30, 60 and 120 Hz', () => {
  const downs = blindPresses(BLIND_HANDS.keys, 2);
  const [entry] = blindEntries(129, 1);
  const { result, state } = playBlind(entry, blindActions(downs));
  assert.equal(result.timeout, false);
  assert.ok(result.downs > 30);
  for (const hz of [30, 60, 120])
    assert.equal(replayAt(hz, entry, downs, result.ticks), stateHash(state));
});

void test('blind trials retain the real unlocked book, replay the same hands across seeds and retry only a loss', () => {
  const entries = blindEntries(129, 2);
  const before = structuredClone(entries);
  const rows = blindTrials(entries, BLIND_HANDS.mash, 2, 2);
  assert.deepEqual(entries, before);
  assert.deepEqual(
    rows.map((r) => r.person),
    [0, 0, 1, 1],
  );
  assert.deepEqual(
    rows.map((r) => r.seed),
    [...entries, ...entries].map((e) => e.seed),
  );
  for (const { trials } of rows) {
    assert.equal(trials[0].paid, 0);
    assert.equal(trials.length, trials[0].cleared ? 1 : 2);
    assert.equal(trials.at(-1).timeout, false);
  }
  assert.throws(
    () => blindTrials(blindEntries(20, 1), BLIND_HANDS.thumbs, 1),
    /not earned/,
  );
  assert.throws(
    () => blindTrials(blindEntries(19, 1), BLIND_HANDS.mash, 1),
    /fresh POWER/,
  );
});
