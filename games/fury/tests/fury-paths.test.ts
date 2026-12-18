import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type EnemyPlacement,
  placeEnemy,
  sampleEnemy,
} from '../src/sim/combat/paths';
import { applyFury, type FuryAction } from '../src/sim/def';
import { createFury, stepFury } from '../src/sim/sim';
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
