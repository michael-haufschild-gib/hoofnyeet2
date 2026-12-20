import assert from 'node:assert/strict';
import test from 'node:test';
import { MobileRotation } from '../../../games/fury/scripts/players/rotate.mjs';
import { createMobilePilot } from '../../../games/fury/scripts/players/mobile.mjs';
import { furySim } from '../../../games/fury/src/sim/def.ts';
import { FOOTWORK } from '../../../games/fury/src/sim/footwork.ts';
import { trackBeat } from '../../../games/fury/src/sim/chart/music.ts';
import {
  lessonWave,
  marchingSheep,
} from '../../../games/fury/tests/combat/entrants.ts';

function listen(pilot, s, tick, fired) {
  const events = [];
  furySim.step(s, pilot.sample(s, tick), events);
  pilot.observe(events);
  for (const e of events) {
    if (e.type === 'special' && e.stage === 'fire') {
      fired.push(e.footwork?.code ?? 'gold');
    }
  }
}

function player(options) {
  const plans = [];
  const pilot = createMobilePilot({
    seed: 11,
    participant: 2,
    cohort: 'speedrunner',
    sight: 'ideal',
    hz: 120,
    tempo: 'title',
    sameMs: 166,
    moveMs: 240,
    adapt: true,
    ...options,
    onPlan: (plan) => plans.push(plan.index + 1),
  });
  let tick = 0;
  function play(level, duration, hits = 0) {
    const s = lessonWave(level);
    s.tally.hits = hits;
    if (level === 58)
      s.tally.recent = FOOTWORK.slice(5, 8).map((move) => move.code);
    s.grid.beat = trackBeat('carnival', 1.05 * 1.2 * 1.1);
    marchingSheep(s, 30, 1);
    pilot.reset(s);
    const fired = [];
    for (let i = 0; i < duration; i++) {
      listen(pilot, s, ++tick, fired);
    }
    pilot.release();
    return fired;
  }
  return { plans, play, pilot };
}

void test('a right-leading 240 ms reach tries the next book entry after two unreachable HOOF to POWER switches without changing the fixed comparison', () => {
  const taps = [];
  const fixed = player({
    adapt: false,
    onEdge: (edge) => {
      if (edge.down && edge.context === 'phrase') taps.push(edge);
    },
  });
  const skilled = player({});
  assert.deepEqual(fixed.play(58, 600), []);
  assert.deepEqual(
    taps.slice(0, 3).map((edge) => edge.pad),
    ['R', 'L', 'P'],
  );
  assert.ok(taps[2].tick - taps[1].tick >= 29);
  assert.ok(taps[4].tick - taps[2].tick >= 29);
  skilled.play(58, 600);
  assert.deepEqual(fixed.plans.slice(0, 3), [9, 9, 9]);
  assert.deepEqual(skilled.plans.slice(0, 3), [9, 9, 10]);
});

void test('a missed sole lesson leaves ordinary play intact and waits for a later level to try it again', () => {
  const p = player({ slip: 1 });
  p.play(20, 500);
  assert.deepEqual(p.plans, [1, 1]);
  assert.deepEqual(p.play(20, 70, 20), ['gold']);
  p.play(20, 300);
  assert.deepEqual(p.plans, [1, 1]);
  p.play(21, 150);
  assert.equal(p.plans[2], 1);
});

void test('a right-leading player with a 200 ms reach waits for both thumbs at the printed pair and lands the ninth move without any extra input', () => {
  for (const hz of [60, 120]) {
    const taps = [];
    const p = player({
      hz,
      adapt: false,
      together: true,
      moveMs: 200,
      onEdge: (edge) => {
        if (edge.down) taps.push(edge);
      },
    });
    assert.deepEqual(p.play(58, 230), ['LRRL.LRL']);
    assert.deepEqual(
      taps.map((edge) => edge.pad),
      ['R', 'L', 'P', 'R', 'L', 'P', 'L', 'S'],
    );
    assert.ok(taps[4].ms - taps[3].ms <= 33);
    assert.equal(taps[2].tick - taps[1].tick, 24);
    assert.equal(taps[5].tick - taps[4].tick, 24);
    assert.equal(taps[6].tick - taps[5].tick, 24);
  }
});

void test('a missed move stays out through a retry until a different title or a new level releases it', () => {
  const rotation = new MobileRotation();
  rotation.enter(49);
  rotation.seen(1);
  rotation.seen(3);
  rotation.enter(50);
  assert.equal(rotation.silence(0), false);
  assert.equal(rotation.silence(0), true);
  rotation.enter(50);
  assert.equal(rotation.choose(4, 0, []), 2);
  assert.equal(rotation.choose(4, 0, ['LLRR.LLR']), 1);
  rotation.seen(2);
  assert.equal(rotation.choose(4, 0, []), 0);
  rotation.silence(0);
  rotation.silence(0);
  rotation.enter(51);
  assert.equal(rotation.changing, false);
  assert.equal(rotation.choose(4, 0, []), 0);
});
