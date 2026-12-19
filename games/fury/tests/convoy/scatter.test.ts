import assert from 'node:assert/strict';
import test from 'node:test';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { placeEnemy } from '../../src/sim/combat/paths';
import { resolveTap } from '../../src/sim/combat/kick';
import { slay } from '../../src/sim/combat/slay';
import { STEP } from '../../src/sim/tuning';
import type { FuryState, Side } from '../../src/sim/types/types';
import { marchingSheep } from '../combat/entrants';
import { stageWave } from '../combat/venue-run';

function mob(s: FuryState, at: number, count: number, side: Side = 1) {
  const e = marchingSheep(s, s.time + at, side);
  e.hard = true;
  e.riders = count;
  return e;
}

void test('a single hit on a four-high load banks four real kills and one hit even if the same target is caught by a second blast', () => {
  const s = stageWave(32);
  s.tally.kills = 5;
  s.mods.teeth = true;
  const e = mob(s, 0, 3);
  resolveTap(s, 1);
  const coins = s.tally.coins;
  assert.equal(s.tally.kills, 9);
  assert.equal(s.tally.hits, 1);
  assert.ok(coins >= 5);
  assert.equal(s.events.filter((ev) => ev.type === 'kill').length, 1);
  assert.equal(s.events.find((ev) => ev.type === 'scatter')?.count, 3);
  slay(s, e, 'blast', 'good');
  assert.equal(s.tally.kills, 9);
  assert.equal(s.tally.coins, coins);
});

void test('a sloppy swing spills the upper rows of an armored gang once and leaves the last rider for the follow-up', () => {
  const s = stageWave(41);
  const e = mob(s, 0.13, 5);
  resolveTap(s, 1);
  assert.equal(s.tally.kills, 4);
  assert.equal(e.riders, 1);
  assert.equal(s.enemies.length, 1);
  assert.ok(e.at - s.time >= 0.2);
  s.time = e.at - 0.13;
  placeEnemy(e, s.time);
  resolveTap(s, 1);
  assert.equal(s.tally.kills, 6);
  assert.equal(s.enemies.length, 0);
});

void test('a clean drive bowls over both hats while a scuffed hoof loses its drive and can bounce off the first helmet', () => {
  for (const [level, hard, slip, kills, hits, clangs] of [
    [29, true, 0, 9, 1, 0],
    [29, true, -1, 9, 1, 0],
    [29, true, 1, 0, 0, 1],
    [29, false, 1, 2, 1, 2],
    [24, true, 1, 2, 1, 2],
  ] as const) {
    const s = stageWave(level);
    s.time = 1.2;
    if (slip) {
      resolveTap(s, slip);
      assert.equal(s.pony.lastKick.grade, 'whiff');
    }
    s.time += 0.25;
    mob(s, 0, 1).hard = hard;
    mob(s, 0.36, 2);
    mob(s, 0.65, 3);
    resolveTap(s, 1);
    for (let i = 0; i < 16; i++) {
      s.time += STEP;
      for (const e of s.enemies) placeEnemy(e, s.time);
      stepMissiles(s);
    }
    assert.equal(s.tally.kills, kills);
    assert.equal(s.tally.hits, hits);
    assert.equal(s.events.filter((ev) => ev.type === 'clang').length, clangs);
  }
});
