import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { defaultFurySave, FURY_SAVE } from '../../src/save/save';
import {
  nextSpecial,
  redeemSpecial,
  specialCharge,
  specialReady,
} from '../../src/sim/combat/charge';
import { checkpointOf, advanceFuryStop } from '../../src/sim/fresh';
import { createFury } from '../../src/sim/sim';
import type { Checkpoint } from '../../src/sim/types/types';
import { marchingSheep, playButtons, SPECIAL_STEPS } from '../combat/entrants';

function current(entry: Checkpoint) {
  const text = encodeSave(FURY_SAVE, { ...defaultFurySave(), run: entry });
  const decoded = decodeSave(FURY_SAVE, () => text);
  assert.equal(decoded.from, 'current');
  return createFury({ seed: entry.seed, resume: decoded.value.run });
}

void test('each SPECIAL threshold needs exactly the printed number of connected kicks, even above level 200', () => {
  const levels = [
    [9, 5],
    [19, 10],
    [29, 15],
    [39, 20],
    [49, 25],
    [99, 30],
    [199, 40],
    [201, 50],
    [1000, 50],
  ] as const;
  for (const [level, cost] of [...SPECIAL_STEPS, ...levels]) {
    const s = createFury({ seed: 11 });
    s.stop = level - 1;
    s.phase = 'wave';
    s.mods.furyGain = 0;
    marchingSheep(s, 20, -1);
    for (let i = 1; i <= cost; i++) {
      marchingSheep(s, s.time + 0.025, 1);
      const events = playButtons(s, 'R', 'S', 'S');
      const stages = events.flatMap((ev) =>
        ev.type === 'special' ? [ev.stage] : [],
      );
      assert.equal(s.tally.hits, i, 'Level ' + level);
      assert.deepEqual(
        stages,
        i === cost ? ['ready', 'fire'] : [],
        'Level ' + level + ' kick ' + i,
      );
      assert.equal(specialCharge(s), i === cost ? 0 : i);
      if (i < cost) for (let t = 0; t < 30; t++) playButtons(s);
    }
  }
});

void test('travel and Continue keep exactly one earned SPECIAL or the actual partial count across each increase', () => {
  for (const [at, [level, cost]] of SPECIAL_STEPS.entries()) {
    const before = SPECIAL_STEPS[at - 1];
    if (!before) continue;
    for (const hits of [0, before[1] - 1, before[1], before[1] + 1, 2 * cost]) {
      const s = createFury({ seed: 11 });
      s.stop = level - 2;
      s.tally.hits = hits;
      const prev = specialCharge(s);
      const next = checkpointOf(s, 'next');
      assert.equal(specialCharge(s), prev);
      const saved = current(next);
      advanceFuryStop(s);
      assert.deepEqual(saved.tally, s.tally);
      const expected: number = hits >= before[1] ? cost : hits;
      assert.equal(specialCharge(saved), expected, 'Level ' + level);
      assert.equal(specialCharge(s), expected);
      assert.equal(s.tally.hits, hits);
      assert.equal(nextSpecial(saved), nextSpecial(s));
    }
  }
});

void test('one Farm bank survives every increase, then a single payment clears all credit and lifetime hits stay real', () => {
  const s = createFury({ seed: 11 });
  s.tally.hits = 5;
  for (const [level, cost] of SPECIAL_STEPS.slice(1)) {
    s.stop = level - 2;
    advanceFuryStop(s);
    assert.equal(specialCharge(current(s.checkpoint)), cost);
  }
  s.phase = 'wave';
  marchingSheep(s, 20, 1);
  assert.equal(specialReady(s), true);
  assert.equal(s.tally.hits, 5);
  assert.equal(redeemSpecial(s, 5), true);
  assert.equal(redeemSpecial(s, 5), false);
  assert.equal(s.tally.carriedKicks, undefined);
  assert.equal(specialCharge(s), 0);
  assert.equal(s.tally.lastSpecial?.uses, 1);
});

void test('a new SPECIAL earned after a loss survives a price increase and a second retry empties it', () => {
  const s = createFury({ seed: 11 });
  s.stop = 8;
  s.tally.deaths = 1;
  s.tally.forfeitedAt = 8;
  s.tally.hits = 13;
  const start = checkpointOf(s, 'next');
  assert.equal(specialCharge(current(start)), 10);
  start.tries = 1;
  start.tally.deaths++;
  const again = current(start);
  assert.equal(specialCharge(again), 0);
  assert.equal(again.tally.hits, 13);
  assert.equal(again.tally.forfeitedAt, 13);
  assert.equal(again.tally.carriedKicks, undefined);
});

void test('a version fifteen level fifty run keeps a loaded Runaway and its printed receipt across both reloads', () => {
  const raw = readFileSync(
    new URL('../fixtures/fury-save-v15.json', import.meta.url),
    'utf8',
  );
  const decoded = decodeSave(FURY_SAVE, () => raw);
  assert.equal(decoded.from, 'migrated');
  const run = decoded.value.run;
  if (!run) assert.fail('missing previous run');
  const s = current(run);
  assert.equal(s.stop, 49);
  assert.equal(specialCharge(s), 30);
  assert.equal(nextSpecial(s), 'runaway');
  assert.equal(s.tally.hits, 1869);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 1841, uses: 89 });
  assert.equal(redeemSpecial(s, 1869), true);
  assert.equal(specialCharge(s), 0);
});

void test('a version fifteen partial charge keeps every actual kick while a full bank stays ready', () => {
  for (const [level, cost] of SPECIAL_STEPS)
    for (const hits of [4, 19, 20, 21]) {
      const raw = JSON.stringify({
        version: 15,
        data: { run: { stop: level - 1, tally: { hits } } },
      });
      const run = decodeSave(FURY_SAVE, () => raw).value.run;
      if (!run) assert.fail('missing previous run');
      const s = current(run);
      assert.equal(s.tally.hits, hits);
      assert.equal(specialCharge(s), hits >= 20 ? cost : Math.min(cost, hits));
    }
});

void test('each old five-kick balance buys a reloadable third move at every new price and never a fourth', () => {
  for (const [level, cost] of SPECIAL_STEPS) {
    for (let kicks = 0; kicks <= 5; kicks++) {
      const tally = { hits: 10 + kicks, lastSpecial: { atHit: 10, uses: 2 } };
      const raw = JSON.stringify({
        version: 9,
        data: { run: { stop: level - 1, seed: 11, tally } },
      });
      const run = decodeSave(FURY_SAVE, () => raw).value.run;
      if (!run) assert.fail('missing old balance');
      const s = current(run);
      s.phase = 'wave';
      marchingSheep(s, 20, 1);
      const fill = kicks === 5 ? cost : Math.min(kicks * 4, kicks + cost - 5);
      assert.equal(specialCharge(s), fill, 'Level ' + level + ' at ' + kicks);
      assert.equal(specialReady(s), kicks === 5);
      s.tally.hits += cost - fill;
      assert.equal(specialReady(s), true);
      const paid = s.tally.hits;
      assert.equal(redeemSpecial(s, paid), true);
      const again = current(checkpointOf(s));
      assert.deepEqual(again.tally.lastSpecial, { atHit: paid, uses: 3 });
      assert.equal(nextSpecial(again), nextSpecial(s));
      assert.equal(specialCharge(again), 0);
      assert.equal(redeemSpecial(again, paid), false);
    }
  }
});
