import assert from 'node:assert/strict';
import test from 'node:test';
import { tinGuard } from '../../src/sim/combat/carry';
import { resolveTap } from '../../src/sim/combat/kick';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { placeEnemy } from '../../src/sim/combat/paths';
import { modsFor } from '../../src/sim/gear/perks';
import { STEP } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { marchingSheep, playButtons } from '../combat/entrants';
import { stageWave } from '../combat/venue-run';

function advance(s: FuryState, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    s.time += STEP;
    for (const e of s.enemies) placeEnemy(e, s.time);
    stepMissiles(s);
  }
}

void test('a clean piggy bank juggle drives the queue on the original side while the pig crosses to the other one', () => {
  const s = stageWave(40);
  s.mods.rubber = true;
  const pig = marchingSheep(s, 0, -1);
  pig.kind = 'pinata';
  pig.actor = 'piggy';
  pig.flips = 2;
  const tin = marchingSheep(s, 0.72, -1);
  tin.hard = true;
  tin.riders = 3;
  const untouched = marchingSheep(s, 0.72, 1);
  resolveTap(s, -1);
  assert.equal(pig.path.type, 'arc');
  assert.equal(pig.flips, 1);
  const wake = s.missiles[0];
  assert.equal(wake?.cause, 'return');
  assert.notEqual(wake?.uid, pig.uid);
  assert.equal(wake?.pierce, 5);
  assert.equal(wake?.side, -1);
  advance(s, 48);
  assert.equal(s.tally.kills, 4);
  assert.equal(s.tally.hits, 1);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [pig.uid, untouched.uid],
  );
  assert.equal(s.missiles.length, 0);
  assert.equal(
    s.events.filter((ev) => ev.type === 'scatter' && ev.clean).length,
    1,
  );
});

void test('the same perfect return gains one more body per lap, and an unearned reach bonus never adds a drive', () => {
  const lanes = [];
  for (const level of [6, 7, 13, 25, 37, 49, 61]) {
    const s = stageWave(level);
    const round = marchingSheep(s, 0, 1);
    round.kind = 'shot';
    resolveTap(s, 1);
    lanes.push(s.missiles[0]?.pierce ?? 0);
    assert.equal(s.tally.hits, 1);
  }
  assert.deepEqual(lanes, [0, 2, 3, 4, 5, 6, 6]);
  const s = stageWave(50);
  s.meter.until = 6;
  const round = marchingSheep(s, 0.28, 1);
  round.kind = 'shot';
  resolveTap(s, 1);
  assert.equal(s.pony.lastKick.grade, 'perfect');
  assert.equal(s.missiles.length, 0);
});

void test('a seven-body spill pays both sixth kills and sets off Dynamite once across the eighth', () => {
  const s = stageWave(49);
  s.tally.kills = 5;
  s.mods.teeth = true;
  s.mods.blastEvery = 8;
  const target = marchingSheep(s, 0, 1);
  target.riders = 6;
  resolveTap(s, 1);
  assert.equal(s.tally.kills, 12);
  assert.equal(s.tally.coins, 33);
  assert.equal(s.events.filter((ev) => ev.type === 'blast').length, 1);
  assert.equal(s.events.filter((ev) => ev.type === 'scatter').length, 1);
  assert.equal(s.events.filter((ev) => ev.type === 'coins').length, 2);
  assert.equal(s.tally.hits, 1);
  assert.equal(s.tally.combo, 1);
});

void test('an airborne load can smash through tin once in each lane on Rubber Bones without hitting its own passengers again', () => {
  const s = stageWave(34);
  s.mods.rubber = true;
  const first = marchingSheep(s, 0, -1);
  first.riders = 2;
  const target = marchingSheep(s, 1.19, 1);
  target.hard = true;
  target.riders = 3;
  resolveTap(s, -1);
  advance(s, 26);
  assert.equal(s.missiles[0]?.bounced, true);
  assert.equal(s.missiles[0]?.side, 1);
  advance(s, 31);
  assert.equal(s.tally.kills, 7);
  assert.equal(s.tally.hits, 1);
  assert.equal(s.missiles.length, 0);
  assert.deepEqual(
    s.events.filter((ev) => ev.type === 'scatter').map((ev) => ev.count),
    [2, 3],
  );
});

void test('Whiff Insurance pays the first accident in full but rapid whiffs cannot out-earn a clean pile', () => {
  const s = stageWave(29);
  s.mods = modsFor(['salvage']);
  marchingSheep(s, 9, -1);
  for (const tick of [0, 22, 48, 239]) {
    s.step = 3605 + tick;
    s.time = s.step * STEP;
    resolveTap(s, tick === 239 ? -1 : 1);
  }
  assert.equal(s.tally.whiffs, 4);
  assert.equal(s.tally.coins, 5);
  s.step += 1;
  s.time = s.step * STEP;
  resolveTap(s, 1);
  assert.equal(s.tally.coins, 10);
  assert.equal(
    s.events.filter((ev) => ev.type === 'proc' && ev.perk === 'salvage').length,
    2,
  );
});

void test('after level 100 a helmet that arrived after the miss still gives a retry quicker recovery', () => {
  for (const tries of [0, 1, 4]) {
    const s = stageWave(129);
    s.checkpoint.tries = tries;
    marchingSheep(s, 1, -1);
    playButtons(s, 'R');
    playButtons(s);
    const tin = marchingSheep(s, 0.32, 1);
    tin.hard = true;
    const delay = 42 - tries * 6;
    while (s.step < delay) playButtons(s);
    assert.equal(tinGuard(s, tin), 'braced');
    playButtons(s);
    assert.equal(tinGuard(s, tin), 'open');
  }
});
