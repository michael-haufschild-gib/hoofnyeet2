import assert from 'node:assert/strict';
import test from 'node:test';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { knockBack, placeEnemy } from '../../src/sim/combat/paths';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { FuryEvent, FuryState, Side } from '../../src/sim/types/types';
import { marchingSheep, playButtons } from '../combat/entrants';
import { stageWave } from '../combat/venue-run';

function roll(s: FuryState, side: Side, d: number, big: boolean) {
  const drive = {
    uid: ++s.uid,
    kind: 'drive' as const,
    side,
    actor: 'sheep' as const,
    d,
    end: d + 450,
    pierce: 4,
    chain: 1,
    big,
    bounced: false,
  };
  s.missiles.push(drive);
  return drive;
}

function pushed(zero: number, side: Side, beat = 0.33) {
  const s = stageWave(63);
  s.step = zero;
  s.time = zero * STEP;
  const touch = (zero + 1) * STEP;
  s.since = s.time;
  s.grid = { beat, zero: touch };
  const rear = marchingSheep(s, touch + (205 - STRIKE) / 600, side);
  rear.kind = 'tank';
  rear.actor = 'lastRide';
  rear.hp = rear.maxHp = 3;
  rear.hard = true;
  rear.v = 600;
  placeEnemy(rear, s.time);
  const drive = roll(s, side, 202.5, true);
  assert.deepEqual(contacts(playButtons(s)), [[drive.uid, rear.uid, 2]]);
  assert.equal(drive.d, 215);
  assert.equal(rear.hp, 1);
  assert.ok(rear.d < drive.d);
  return { s, rear, drive };
}

function contacts(events: FuryEvent[]) {
  return events.flatMap((e) =>
    e.type === 'bowled' ? [[e.source, e.uid, e.chain]] : [],
  );
}

void test('a tank sliding behind a drive keeps its last hit point and the drive keeps its next hit', () => {
  for (const zero of [0, 87265]) {
    for (const side of [-1, 1] as const) {
      const { s, rear, drive } = pushed(zero, side);
      const receipt = s.tally.score;
      const ev = playButtons(s);
      assert.ok(rear.d > 210 && rear.d < 215);
      assert.deepEqual(contacts(ev), []);
      assert.equal(rear.hp, 1);
      assert.equal(drive.pierce, 3);
      assert.equal(drive.chain, 2);
      assert.equal(s.tally.score, receipt);
    }
  }
});

void test('a fresh drive through the same sliding tank earns a kill while its predecessor keeps moving', () => {
  const { s, rear, drive } = pushed(87265, 1);
  const other = roll(s, 1, 204, false);
  const ev = playButtons(s);
  assert.deepEqual(contacts(ev), [[other.uid, rear.uid, 2]]);
  assert.equal(ev.find((e) => e.type === 'kill')?.uid, rear.uid);
  assert.equal(other.pierce, 3);
  assert.equal(drive.pierce, 3);
});

void test('a heavy overtaking a real drive can meet its leading edge again', () => {
  const { s, rear, drive } = pushed(87265, -1, 0.8);
  const before = playButtons(s);
  assert.deepEqual(contacts(before), []);
  assert.ok(rear.d > drive.d);
  const log: FuryEvent[] = [];
  for (let i = 0; i < 30; i++) log.push(...playButtons(s));
  assert.deepEqual(contacts(log), [[drive.uid, rear.uid, 3]]);
  assert.equal(log.find((e) => e.type === 'kill')?.uid, rear.uid);
});

void test('a thrower already behind the drive stays put while the body ahead takes the full hit', () => {
  const s = stageWave(63);
  const thrower = marchingSheep(s, 1, 1);
  thrower.kind = 'thrower';
  thrower.ammo = 1;
  thrower.next = 4;
  thrower.path = { type: 'hold', d: 250 };
  placeEnemy(thrower, s.time);
  const next = marchingSheep(s, 0.83, 1);
  const drive = roll(s, 1, 251, false);
  assert.deepEqual(contacts(playButtons(s)), [[drive.uid, next.uid, 2]]);
  assert.equal(thrower.hp, 1);
  assert.equal(drive.pierce, 3);
});

void test('a sprinter creeping past the beat cannot be struck by a drive that has already passed', () => {
  const s = stageWave(95);
  const runner = marchingSheep(s, -4 / 90, -1);
  runner.kind = 'runner';
  runner.path = { type: 'dash' };
  runner.v = 960;
  placeEnemy(runner, s.time);
  assert.equal(runner.d, 88);
  const drive = roll(s, -1, 89, true);
  assert.deepEqual(contacts(playButtons(s)), []);
  assert.equal(runner.hp, 1);
  assert.equal(drive.pierce, 4);
});

void test('a drive meeting a tank exactly on a prior tick never earns the same crossing twice on a long clock', () => {
  for (const zero of [0, 599, 17412, 416885]) {
    const s = stageWave(63);
    const at = (zero + 1) * STEP;
    s.step = zero;
    s.time = zero * STEP;
    s.since = s.time;
    s.grid = { beat: 0.33, zero: at };
    const tank = marchingSheep(s, at + 0.2, 1);
    tank.hp = tank.maxHp = 3;
    tank.v = 600;
    placeEnemy(tank, at);
    const drive = roll(s, 1, tank.d - 12.5, true);
    placeEnemy(tank, s.time);
    assert.deepEqual(contacts(playButtons(s)), [[drive.uid, tank.uid, 2]]);
    assert.equal(tank.d, drive.d);
    assert.deepEqual(contacts(playButtons(s)), []);
    assert.equal(tank.hp, 1);
  }
});

void test('a second shove in the same tick cannot erase a crossing that already happened', () => {
  const s = stageWave(90);
  const body = marchingSheep(s, 0.14, 1);
  body.v = 1000;
  placeEnemy(body, s.time);
  const drive = roll(s, 1, 231, false);
  assert.equal(body.d, 232);
  knockBack(body, s.time, 0.02);
  s.time = ++s.step * STEP;
  placeEnemy(body, s.time);
  assert.ok(body.d + body.v * STEP < drive.d);
  knockBack(body, s.time, 0.4);
  stepMissiles(s);
  assert.deepEqual(contacts(s.events), [[drive.uid, body.uid, 2]]);
  assert.equal(s.tally.kills, 1);
});
