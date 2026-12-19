import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCharge } from '../../src/sim/combat/charge';
import { placeEnemy } from '../../src/sim/combat/paths';
import type { FuryEvent, FuryState, Side } from '../../src/sim/types/types';
import { chargedWave, marchingSheep, playButtons } from './entrants';

function row(s: FuryState, d: number, side: Side = 1) {
  const e = marchingSheep(s, 5, side);
  e.v = 0;
  e.path = { type: 'hold', d };
  placeEnemy(e, s.time);
  return e;
}

function release(s: FuryState, ticks = 28) {
  const cues: FuryEvent[] = playButtons(s, 'S', 'S', 'S');
  for (let t = 1; t < ticks; t++) cues.push(...playButtons(s));
  return cues;
}

void test('two crowded lanes release just one grunt and one runner per paid move however many times SPECIAL is pressed', () => {
  const s = chargedWave();
  const left = row(s, 98, -1);
  left.kind = 'runner';
  const right = row(s, 98);
  for (const side of [-1, 1] as const) {
    row(s, 119, side);
    row(s, 312, side);
    row(s, 346, side);
  }
  const events = release(s);
  const drives = events.filter((e) => e.type === 'launch');
  assert.deepEqual(
    drives.map((e) => e.uid).sort((a, b) => a - b),
    [left.uid, right.uid],
  );
  assert.equal(s.tally.kills, 6);
  assert.deepEqual(
    s.enemies.map((e) => e.d),
    [346, 346],
  );
  assert.equal(s.tally.hits, 20);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 20, uses: 1 });
  assert.equal(specialCharge(s), 0);
});

void test('with rubber and extra pierce the flying grunt still stops after two new bodies and never gets a second lane', () => {
  const s = chargedWave();
  s.mods.rubber = true;
  s.mods.pierce = 5;
  s.mods.driveSpan = 1.7;
  row(s, 100);
  row(s, 295);
  row(s, 300);
  const far = row(s, 345);
  const other = row(s, 312, -1);
  const events = release(s, 63);
  assert.deepEqual(s.enemies, [far, other]);
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'kill' ? [e.cause] : [])),
    ['special', 'drive', 'drive'],
  );
  assert.equal(s.missiles.length, 0);
});

void test('only the target exactly 300 units beyond the front of the queue falls on the last flight step', () => {
  const s = chargedWave();
  s.mods.driveSpan = 1.7;
  row(s, 100);
  const at = row(s, 400);
  const over = row(s, 401);
  release(s);
  assert.equal(s.enemies.includes(at), false);
  assert.deepEqual(s.enemies, [over]);
});

void test('the body and the returning fists never each damage the same tank on a single payment', () => {
  const s = chargedWave(1);
  const first = row(s, 103);
  const close = row(s, 116);
  const next = row(s, 233);
  for (const tank of [close, next]) {
    tank.kind = 'tank';
    tank.hp = 9;
    tank.maxHp = 9;
  }
  const events = release(s, 104);
  assert.equal(close.hp, 7);
  assert.equal(next.hp, 8);
  assert.deepEqual(s.meter.special?.caught, [close.uid, first.uid, next.uid]);
  assert.deepEqual(
    events.filter((e) => e.type === 'launch').map((e) => e.uid),
    [first.uid],
  );
});

void test('a tin hat turns the flying sheep away, a bystander ducks it and a boss blocks the row behind it', () => {
  const s = chargedWave();
  row(s, 100);
  const vip = row(s, 188);
  vip.kind = 'vip';
  const metal = row(s, 295);
  metal.hard = true;
  const boss = row(s, 319);
  boss.kind = 'boss';
  boss.hp = 8;
  boss.maxHp = 8;
  boss.next = 5;
  const queue = row(s, 365);
  const cues = release(s);
  assert.deepEqual(
    cues.filter((e) => e.type === 'clang').map((e) => e.uid),
    [metal.uid],
  );
  assert.deepEqual(s.enemies, [vip, metal, boss, queue]);
  assert.equal(boss.hp, 8);
  assert.equal(s.missiles.length, 0);
});

void test('a bomb near the rear of the line still explodes when the flying body sets it off', () => {
  const s = chargedWave();
  row(s, 100);
  const keg = row(s, 360);
  keg.kind = 'bomber';
  const beyond = row(s, 423);
  const cues = release(s);
  assert.deepEqual(
    cues.flatMap((e) => (e.type === 'kill' ? [[e.uid, e.cause]] : [])).slice(1),
    [
      [keg.uid, 'drive'],
      [beyond.uid, 'blast'],
    ],
  );
  assert.equal(s.tally.kills, 3);
});
