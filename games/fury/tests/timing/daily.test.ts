import assert from 'node:assert/strict';
import test from 'node:test';
import { hashSeed } from '../../../../packages/core/src/index';
import { bankFuryRun } from '../../src/progress';
import { defaultFurySave, type FurySave } from '../../src/save/save';
import { furyClock } from '../../src/sim/clock';
import { createFury } from '../../src/sim/sim';
import { optionsFor, planRun } from '../../src/ui/selection';
import { playFury, standStill } from '../support/fury-bot';

function daily(day: string, save: FurySave) {
  const plan = planRun('daily', save, day);
  assert.deepEqual(plan, {
    seed: hashSeed('fury-daily:' + day),
    daily: day,
    resume: null,
  });
  return createFury(optionsFor(plan, save));
}

for (const [day, ticks, score] of [
  ['2026-12-20', 3049, 26290],
  ['2026-12-21', 2990, 27850],
  ['2026-12-22', 2883, 31160],
] as const) {
  void test(`on ${day} first play, a saved loss and a prior clear get one Daily chart, time and score`, () => {
    const fresh = defaultFurySave();
    const lost = createFury({ seed: 11 });
    standStill(lost);
    const saved = bankFuryRun(fresh, lost, null, true);
    const won = createFury({ seed: 11, tutorial: true });
    playFury(won, (now) => now.phase === 'travel');
    const cleared = bankFuryRun(fresh, won, null, false);
    assert.equal(saved.run?.tries, 1);
    assert.equal(cleared.run?.stop, 1);
    assert.equal(cleared.tutorialDone, true);
    const runs = [fresh, saved, cleared].map((save) => {
      const s = daily(day, save);
      playFury(s, (now) => now.phase === 'wave');
      const chart = structuredClone(s.chart);
      playFury(s, (now) => now.phase === 'travel');
      const paid = bankFuryRun(save, s, day, false);
      assert.equal(paid.run, save.run);
      assert.deepEqual(paid.daily, { day, score });
      assert.equal(furyClock(s).runTicks, ticks);
      return chart;
    });
    assert.deepEqual(runs[0], runs[2]);
    assert.deepEqual(runs[1], runs[2]);
  });
}

void test('a Daily loss keeps the same moving wave for Again and a fresh endless tour still teaches with waiting sheep', () => {
  const day = '2026-12-20';
  const save = defaultFurySave();
  const lost = daily(day, save);
  standStill(lost);
  const recorded = bankFuryRun(save, lost, day, true);
  const plan = { ...planRun('daily', recorded, day), resume: lost.checkpoint };
  const again = createFury({ ...optionsFor(plan, recorded), retry: 'death' });
  standStill(again);
  assert.equal(again.step, 968 + 360);
  assert.equal(recorded.run, null);
  const fresh = createFury(
    optionsFor(planRun('fresh', recorded, day), recorded, 11),
  );
  playFury(fresh, (now) => now.phase === 'wave');
  assert.equal(fresh.chart.filter((note) => note.wait).length, 4);
});
