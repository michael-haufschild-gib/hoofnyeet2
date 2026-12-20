import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveTap } from '../../src/sim/combat/kick';
import { drivePosition, stepMissiles } from '../../src/sim/combat/missiles';
import { DRIVE_SPEED, STEP } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { stageWave } from '../combat/venue-run';
import { marchingSheep } from '../combat/entrants';
import { rollingStrike, fixedThrower } from './lane';

function hits(s: FuryState) {
  return s.events.flatMap((e) => (e.type === 'bowled' ? [e.uid] : []));
}

void test('a late drive takes the final visible target and leaves the next thrower untouched on both sides', () => {
  for (const side of [-1, 1] as const) {
    const { s, drive } = rollingStrike(41, side);
    const first = fixedThrower(s, side, 240);
    const last = fixedThrower(s, side, 372);
    const next = fixedThrower(s, side, 373);
    const pierce = drive.pierce;
    for (let i = 0; i < 12; i++) stepMissiles(s);
    assert.deepEqual(hits(s), [first]);
    for (let i = 12; i < 36; i++) stepMissiles(s);
    assert.equal(s.missiles.length, 1);
    assert.deepEqual(hits(s), [first]);
    stepMissiles(s);
    assert.equal(s.missiles.length, 0);
    assert.deepEqual(hits(s), [first, last]);
    assert.equal(drive.pierce, pierce - 2);
    assert.deepEqual(
      s.enemies.map((e) => e.uid),
      [next],
    );
  }
});

void test('the opening tour and the boss keep a drive through the back row', () => {
  for (const [level, boss] of [
    [40, false],
    [41, true],
    [100, true],
  ] as const) {
    const { s } = rollingStrike(level, 1, boss);
    const past = fixedThrower(s, 1, 430);
    for (let i = 0; i < 28; i++) stepMissiles(s);
    assert.deepEqual(hits(s), [past]);
  }
});

void test('rubber bones keeps both volleys, and the returning body uses its new lane only up to the bend', () => {
  const { s, drive } = rollingStrike(75, 1);
  s.mods.rubber = true;
  const a = fixedThrower(s, 1, 353);
  const b = fixedThrower(s, -1, 372);
  const beyond = fixedThrower(s, -1, 415);
  for (let i = 0; i < 37; i++) stepMissiles(s);
  assert.deepEqual(hits(s), [a]);
  const bounce = s.missiles[0];
  if (!bounce) throw new Error('Missing rebound');
  assert.equal(bounce.uid, drive.uid);
  assert.equal(bounce.bounced, true);
  assert.equal(bounce.d, 60);
  assert.equal(bounce.side, -1);
  assert.equal(bounce.end, 510);
  for (let i = 0; i < 36; i++) stepMissiles(s);
  assert.equal(s.missiles.length, 0);
  assert.deepEqual(hits(s), [a, b]);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [beyond],
  );
});

void test('broad Rage kicks still catch the farthest target and leave the next opposite press free', () => {
  const s = stageWave(75);
  s.meter.until = 6;
  s.mods.reach = 1.25;
  const a = marchingSheep(s, 0.7, 1);
  const b = marchingSheep(s, 0.55, 1);
  const c = marchingSheep(s, 0.7, -1);
  assert.equal(a.d, 232);
  resolveTap(s, 1);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [c.uid],
  );
  stepMissiles(s);
  resolveTap(s, -1);
  const fired = s.missiles.filter((m) => m.kind === 'drive').map((m) => m.uid);
  assert.deepEqual(fired, [a.uid, b.uid, c.uid]);
  assert.equal(s.meter.until, 6);
});

void test('a planted drive keeps its real launch, every forward step and its exact travel budget', () => {
  for (const side of [-1, 1] as const) {
    const { s, drive } = rollingStrike(100, side);
    const d = drive.d;
    assert.equal(d, 91);
    for (let i = 0; i < 37; i++) {
      const x = drivePosition(drive);
      stepMissiles(s);
      const to = drivePosition(drive);
      assert.ok(to > x);
      assert.ok(to - x <= DRIVE_SPEED * STEP + 1e-5);
      assert.ok(to <= 372);
    }
    assert.equal(drivePosition(drive), 372);
    assert.equal(drive.d, d + 37 * DRIVE_SPEED * STEP);
    assert.deepEqual(s.missiles, []);
  }
});
