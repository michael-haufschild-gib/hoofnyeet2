import assert from 'node:assert/strict';
import test from 'node:test';
import { hashSeed } from '../../../../packages/core/src/index';
import { bankFuryRun } from '../../src/progress';
import { defaultFurySave, type FurySave } from '../../src/save/save';
import { furyClock } from '../../src/sim/clock';
import { createFury } from '../../src/sim/sim';
import { optionsFor, planRun } from '../../src/ui/selection';
import { playFury, standStill } from '../support/fury-bot';

function freeStart(
  level: number,
  seed: number,
  save: FurySave = defaultFurySave(),
) {
  const plan = planRun({ freeLevel: level }, save, seed);
  assert.equal(plan.free, true);
  assert.equal(plan.replacing, undefined);
  const state = createFury(optionsFor(plan, save));
  assert.equal(state.seed, seed);
  assert.equal(state.stop, level - 1);
  return state;
}

for (const [day, ticks, score] of [
  ['2026-12-20', 3049, 26290],
  ['2026-12-21', 2990, 27850],
  ['2026-12-22', 2883, 31160],
] as const) {
  void test(`Free Play level 1 keeps chart, time and score for the ${day} replay seed across older saves`, () => {
    const fresh = defaultFurySave();
    const lost = createFury({ seed: 11 });
    standStill(lost);
    const saved = bankFuryRun(fresh, lost, true);
    const won = createFury({ seed: 11, tutorial: true });
    playFury(won, (now) => now.phase === 'travel');
    const cleared = bankFuryRun(fresh, won, false);
    assert.equal(saved.run?.tries, 1);
    assert.equal(cleared.run?.stop, 1);
    assert.equal(cleared.tutorialDone, true);
    const runs = [fresh, saved, cleared].map((save) => {
      const before = structuredClone(save);
      const s = freeStart(1, hashSeed('fury-daily:' + day), save);
      playFury(s, (now) => now.phase === 'wave');
      const chart = structuredClone(s.chart);
      playFury(s, (now) => now.phase === 'travel');
      assert.deepEqual(save, before);
      assert.equal(s.tally.score, score);
      assert.equal(furyClock(s).runTicks, ticks);
      return chart;
    });
    assert.deepEqual(runs[0], runs[2]);
    assert.deepEqual(runs[1], runs[2]);
  });
}

void test('a Free Play death keeps the opening, the seed and both clocks through Again while the career still teaches with waiting sheep', () => {
  const seed = hashSeed('fury-daily:2026-12-20');
  const save = defaultFurySave();
  const lost = freeStart(1, seed, save);
  standStill(lost);
  const plan = {
    ...planRun({ freeLevel: 1 }, save, seed),
    resume: lost.checkpoint,
  };
  const again = createFury({ ...optionsFor(plan, save), retry: 'death' });
  standStill(again);
  assert.equal(again.step, 968 + 360);
  assert.deepEqual(furyClock(again), {
    runTicks: lost.step + again.step,
    levelTicks: lost.step + again.step,
    partial: false,
  });
  assert.equal(save.run, null);
  const fresh = createFury(optionsFor(planRun('fresh', save, 11), save));
  playFury(fresh, (now) => now.phase === 'wave');
  assert.equal(fresh.chart.filter((note) => note.wait).length, 4);
});
