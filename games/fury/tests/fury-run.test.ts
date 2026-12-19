import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bankFuryProgress,
  defaultFurySave,
  parseFurySave,
} from '../src/save/save';
import { createFury } from '../src/sim/sim';
import { playFury, standStill } from './support/fury-bot';

void test('a pony that kicks on the beat clears eight levels without dying', () => {
  for (const seed of [11, 2024, 90210]) {
    const s = createFury({ seed });
    let resume = s.checkpoint;
    for (let level = 0; level < 8; level += 1) {
      const run = createFury({ seed, resume });
      playFury(run, (now) => now.stop > level);
      assert.equal(run.phase === 'dead', false, 'died on level ' + (level + 1));
      assert.equal(run.stop, level + 1, 'seed ' + seed + ' stuck at ' + level);
      resume = run.checkpoint;
    }
  }
});

void test('there is no one-hit kill: it takes every hidden hit point, and health is back next level', () => {
  const s = createFury({ seed: 5 });
  const hurts = standStill(s).filter((ev) => ev.type === 'hurt').length;
  assert.equal(s.phase, 'dead');
  assert.ok(hurts >= 3, 'died after ' + hurts + ' hits');
  assert.equal(s.tally.deaths, 1);
  const again = createFury({ seed: 5, resume: s.checkpoint });
  assert.equal(again.pony.hearts, again.pony.maxHearts);
});

void test('a death sends the run back to the top of the same level, perks and score intact', () => {
  const s = createFury({ seed: 31 });
  playFury(s, (now) => now.stop === 2);
  assert.equal(s.stop, 2);
  const kept = structuredCloneOf(s.checkpoint);
  assert.equal(kept.stop, 2);
  assert.equal(kept.perks.length, 2);
  standStill(s);
  assert.equal(s.phase, 'dead');
  const again = createFury({ seed: s.seed, resume: s.checkpoint });
  assert.equal(again.stop, 2);
  assert.deepEqual(again.perks, kept.perks);
  assert.equal(again.tally.score, kept.tally.score);
  assert.equal(again.tally.deaths, 1);
  assert.deepEqual(again.muts, s.muts);
});

function structuredCloneOf<T>(value: T): T {
  const copy: T = JSON.parse(JSON.stringify(value));
  return copy;
}

void test('dying over and over on one level earns pity, and the next level takes it away', () => {
  const s = createFury({ seed: 5 });
  const base = s.pony.maxHearts;
  let resume = s.checkpoint;
  for (let death = 0; death < 4; death += 1) {
    const run = createFury({ seed: 5, resume });
    standStill(run);
    resume = run.checkpoint;
  }
  const pitied = createFury({ seed: 5, resume });
  assert.equal(pitied.pony.maxHearts, base + 2);
  playFury(pitied, (now) => now.stop === 1);
  assert.equal(pitied.stop, 1);
  assert.equal(pitied.pony.maxHearts, base);
  assert.equal(pitied.checkpoint.tries, 0);
});

void test('the save keeps a run in progress and throws rubbish away', () => {
  const s = createFury({ seed: 31 });
  playFury(s, (now) => now.stop === 1);
  const save = { ...defaultFurySave(), run: s.checkpoint };
  const back = parseFurySave(JSON.stringify(save));
  assert.deepEqual(back.run, s.checkpoint);
  assert.equal(parseFurySave('{').run, null);
  const forged = parseFurySave(
    JSON.stringify({ run: { seed: 4, stop: 3, perks: ['nope'], tally: {} } }),
  );
  assert.deepEqual(forged.run?.perks, []);
  assert.equal(forged.run?.stop, 3);
  assert.equal(forged.run?.tally.score, 0);
});

void test('a first death on the Farm keeps its opening pair for Again until the player finishes the round', () => {
  const seed = 11;
  const start = createFury({ seed, tutorial: true });
  const earlier = start.checkpoint.tally;
  standStill(start);
  assert.equal(start.phase, 'dead');
  const lost = bankFuryProgress(
    defaultFurySave(),
    start.tally,
    earlier,
    0,
    null,
  );
  assert.equal(lost.tutorialDone, false);
  const retry = createFury({
    seed,
    resume: start.checkpoint,
    tutorial: !lost.tutorialDone,
  });
  playFury(retry, (s) => s.phase === 'wave');
  assert.deepEqual(
    retry.chart.slice(0, 2).map((e) => [e.actor, e.wait]),
    [
      ['sheep', true],
      ['sheep', true],
    ],
  );
  playFury(retry, (s) => s.stop === 1);
  assert.equal(retry.stop, 1);
  const won = bankFuryProgress(
    lost,
    retry.tally,
    start.checkpoint.tally,
    1,
    null,
  );
  assert.equal(won.tutorialDone, true);
  assert.equal(
    bankFuryProgress(won, start.tally, earlier, 0, '2026-12-18').tutorialDone,
    true,
  );
});

void test('banking counts only what was earned since the checkpoint', () => {
  const s = createFury({ seed: 31 });
  playFury(s, (now) => now.stop === 1);
  const first = bankFuryProgress(
    defaultFurySave(),
    s.tally,
    s.checkpoint.tally,
    1,
    null,
  );
  const twice = bankFuryProgress(first, s.tally, s.tally, 1, null);
  assert.equal(twice.kills, first.kills);
  assert.equal(twice.coins, first.coins);
  assert.equal(first.best, s.tally.score);
  assert.equal(first.bestWorlds, 1);
});
