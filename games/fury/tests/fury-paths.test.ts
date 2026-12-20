import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type EnemyPlacement,
  placeEnemy,
  sampleEnemy,
} from '../src/sim/combat/paths';
import { applyFury, type FuryAction } from '../src/sim/def';
import { challengeAt, composeWave } from '../src/sim/chart/compose';
import { realmAt, standardRoute } from '../src/sim/content/realms';
import { createFury, furyLevel, stepFury } from '../src/sim/sim';
import { STEP } from '../src/sim/tuning';
import type { Enemy } from '../src/sim/types/types';
import { perfectBot } from './support/fury-bot';

const copyOf = (e: Enemy): Enemy => JSON.parse(JSON.stringify(e));

void test('sampleEnemy puts every attacker of five levels of seed 11 and of a tutorial left alone for 20 s where placeEnemy would, a step and a step and a half ahead, and leaves the attacker as it was', () => {
  const seen = new Set<string>();
  const out: EnemyPlacement = { x: 0, y: 0, d: 0, side: 1 };
  let samples = 0;
  const runs = [
    { options: { seed: 11 }, levels: 5, idle: 0 },
    { options: { seed: 11, tutorial: true }, levels: 1, idle: 20 },
  ];
  for (const { options, levels, idle } of runs) {
    const s = createFury(options);
    const act = (action: FuryAction) => applyFury(s, action);
    while (s.stop < levels && s.phase !== 'dead') {
      for (const e of s.enemies) {
        const before = JSON.stringify(e);
        for (const time of [s.time + STEP, s.time + STEP * 1.5]) {
          const placed = copyOf(e);
          placeEnemy(placed, time);
          sampleEnemy(e, time, out);
          const { x, y, d, side } = placed;
          assert.deepEqual(out, { x, y, d, side }, e.kind + ' ' + e.path.type);
          samples += 1;
        }
        assert.equal(JSON.stringify(e), before);
        seen.add(e.path.type);
        if (e.shove) seen.add('shove');
        if (e.wait) seen.add('wait');
      }
      stepFury(s);
      s.events.length = 0;
      if (s.time > idle) perfectBot(s, act);
    }
  }
  const kinds = ['arc', 'dash', 'hold', 'lob', 'lunge', 'march', 'shove'];
  assert.deepEqual([...seen].sort(), [...kinds, 'swoop', 'wait']);
  assert.ok(samples > 20000, 'only ' + samples + ' samples');
});

void test('sampleEnemy writes into the attacker itself exactly what placeEnemy writes, when it is handed the attacker as its output', () => {
  const s = createFury({ seed: 2024 });
  const act = (action: FuryAction) => applyFury(s, action);
  let checked = 0;
  while (s.stop < 2) {
    for (const e of s.enemies) {
      const placed = copyOf(e);
      const sampled = copyOf(e);
      placeEnemy(placed, s.time + STEP);
      sampleEnemy(sampled, s.time + STEP, sampled);
      const { x, y, d, side } = placed;
      assert.deepEqual(
        [sampled.x, sampled.y, sampled.d, sampled.side],
        [x, y, d, side],
      );
      checked += 1;
    }
    stepFury(s);
    s.events.length = 0;
    perfectBot(s, act);
  }
  assert.ok(checked > 5000, 'only ' + checked + ' attackers checked');
});

const stageTwenty = 1 + (72 - (40 * 66) / 86 - 24) * 0.014;

function softened(original: number) {
  return stageTwenty + (original - stageTwenty) * 0.9;
}

void test('the first twenty stages keep both waves and the boss escort before the speed gain falls by ten percent', () => {
  const s = createFury({ seed: 11 });
  const pace = (stop: number, wave: number) => {
    s.stop = stop;
    s.wave = wave;
    return challengeAt(furyLevel(s), 0.5).speed;
  };
  for (let wave = 0; wave <= 2; wave++) {
    assert.equal(pace(2, wave), 170 + (4 + wave) * 7);
    for (let stop = 3; stop < 20; stop++) {
      const at = stop * 4 - 4 + wave;
      const progress = at - 40 * ((at - 6) / 86);
      const gain = 1 + Math.max(0, progress - 24) * 0.014;
      assert.equal(pace(stop, wave), Math.min(400, 170 + progress * 7) * gain);
    }
    const old = 1 + (52 + wave - 24) * 0.014;
    assert.equal(pace(24, wave), 400 * softened(old));
    assert.ok(pace(14, wave) < pace(24, wave));
    for (let stop = 3; stop <= 25; stop++)
      assert.ok(pace(stop, wave) > pace(stop - 1, wave));
  }
});

void test('level 25 reduces the speed gain for runner and grunt ceilings without slowing the score', () => {
  const grid = { beat: 0.5, zero: 0 };
  const realm = realmAt(standardRoute(), 24);
  const notes = (level: number) =>
    composeWave(realm, level, () => 0.5, grid, 0);
  const chart = notes(92);
  assert.deepEqual(challengeAt(92, 0.5), {
    tier: 8,
    bars: 6,
    speed: 400 * softened(1.392),
  });
  const runner = chart.find((note) => note.kind === 'runner');
  const grunt = chart.find((note) => note.kind === 'grunt');
  if (!runner || !grunt) assert.fail('Missing runner or grunt');
  assert.equal(runner.v, 450 * softened(1.392));
  assert.equal(grunt.v, 360 * softened(1.392));
});

void test('the third sun keeps its plateau and the final tour scales only the speed gained past level 20', () => {
  const beat = 0.5;
  assert.ok(challengeAt(60, beat).speed < challengeAt(96, beat).speed);
  assert.ok(challengeAt(100, beat).speed < challengeAt(136, beat).speed);
  assert.equal(challengeAt(136, beat).speed, 400 * softened(2));
  assert.equal(challengeAt(140, beat).speed, 400 * softened(2));
  for (const [stage, old] of [
    [30, 668.8],
    [40, 824],
    [129, 1536],
    [200, 2104],
  ] as const) {
    const speed = challengeAt(4 * stage - 8, beat).speed;
    const base = challengeAt(72, beat).speed;
    assert.ok(Math.abs((speed - base) / (old - base) - 0.9) < 1e-10);
  }
});
