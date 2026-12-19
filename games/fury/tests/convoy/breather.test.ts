import assert from 'node:assert/strict';
import test from 'node:test';
import { stepContacts } from '../../src/sim/combat/contact';
import { resolveTap } from '../../src/sim/combat/kick';
import { placeEnemy } from '../../src/sim/combat/paths';
import { modsFor } from '../../src/sim/gear/perks';
import { gradeLevel, levelMarks } from '../../src/sim/gear/rank';
import { KICK_LOCK, STEP } from '../../src/sim/tuning';
import type { FuryState, Side } from '../../src/sim/types/types';
import { marchingSheep } from '../combat/entrants';
import { stageWave } from '../combat/venue-run';

function crash(s: FuryState, side: Side, kind: 'boss' | 'shot', at: number) {
  const e = marchingSheep(s, at, side);
  e.kind = kind;
  e.v = 335;
  e.path =
    kind === 'boss'
      ? { type: 'lunge', span: 0.47, d: 250 }
      : { type: 'lob', span: 0.7, apex: 95 };
  placeEnemy(e, s.time);
  return e;
}

function advance(s: FuryState, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    s.time += STEP;
    for (const e of s.enemies) placeEnemy(e, s.time);
    stepContacts(s);
  }
}

void test('an escort that takes the hoof leaves a fifth of a second to catch a lunging boss or its round', () => {
  for (const kind of ['boss', 'shot'] as const) {
    const s = stageWave(7);
    s.time = 1;
    const escort = marchingSheep(s, 0.74, 1);
    const second = crash(s, 1, kind, 0.78);
    assert.ok(escort.d < second.d);
    resolveTap(s, 1);
    assert.equal(s.enemies.length, 1);
    assert.equal(s.enemies[0]?.uid, second.uid);
    advance(s, 24);
    assert.equal(s.tally.hurts, 0);
    resolveTap(s, 1);
    assert.equal(s.tally.hits, 2);
    assert.equal(s.enemies.length, 0);
  }
});

void test('a trapped boss lunge gives a full reaction after the lock and never rewinds the nose out of reach', () => {
  const s = stageWave(7);
  s.time = 1;
  marchingSheep(s, 0.74, 1);
  const boss = crash(s, 1, 'boss', 0.78);
  resolveTap(s, 1);
  const contact = boss.d;
  placeEnemy(boss, s.time);
  assert.equal(boss.d, contact);
  for (let i = 0; i < 34; ++i) {
    advance(s, 1);
    assert.ok(boss.d <= 92);
  }
  assert.equal(s.tally.hurts, 0);
  resolveTap(s, 1);
  assert.equal(s.tally.hits, 2);
  assert.equal(s.enemies.length, 0);
});

void test('a charge reaching the strike line one tick after a competing hit grants the same counter as a late one', () => {
  for (const at of [1, 1 + STEP, 1 + KICK_LOCK, 1.12]) {
    const s = stageWave(7);
    s.time = 1;
    marchingSheep(s, 0.88, 1);
    const boss = crash(s, 1, 'boss', at);
    resolveTap(s, 1);
    assert.equal(boss.at, Math.max(1 + KICK_LOCK, at));
    advance(s, 34);
    assert.equal(s.tally.hurts, 0);
    resolveTap(s, 1);
    assert.equal(s.tally.hits, 2);
  }
});

void test('only a connected hoof checks a collision on its side and the exposed attacker still hurts a passive player', () => {
  for (const side of [-1, 1] as const) {
    const s = stageWave(7);
    s.time = 1;
    marchingSheep(s, 0.74, 1);
    const second = crash(s, side, 'boss', 0.78);
    const next = crash(s, 1, 'shot', 1.02);
    resolveTap(s, 1);
    assert.equal(next.at, 1.02);
    assert.equal(second.at, side === 1 ? 1 + KICK_LOCK : 0.78);
    advance(s, 7);
    assert.equal(s.tally.hurts, side === 1 ? 0 : 1);
    advance(s, 36);
    assert.equal(s.tally.hurts, 1);
  }
});

void test('judges triple the grade premium and pay for whole marks after the first circuit while C keeps one coin', () => {
  for (const level of [12, 13, 60]) {
    const purse = [];
    const points = [];
    for (const perfects of [0, 84, 94, 100]) {
      const s = stageWave(level);
      s.tally.hits = 100;
      s.tally.perfects = perfects;
      s.tally.tricks = perfects === 100 ? 2 : 0;
      gradeLevel(s);
      const event = s.events.find((e) => e.type === 'rank');
      assert.equal(event?.coins, s.tally.coins);
      assert.equal(event?.points ?? 0, s.tally.score);
      points.push(s.tally.score);
      purse.push(s.tally.coins);
    }
    assert.deepEqual(purse, level === 12 ? [1, 4, 8, 15] : [1, 48, 92, 157]);
    assert.deepEqual(
      points,
      level === 12 ? [0, 0, 0, 0] : [0, 76000, 140000, 228000],
    );
  }
});

void test('a perfect return tour pays more than the same S with a fully insured whiff and the same combo', () => {
  for (const miss of [false, true]) {
    const s = stageWave(60);
    s.mods = modsFor(['trifle', 'salvage', 'magnet', 'jury']);
    s.step = 300;
    s.time = s.step * STEP;
    s.tally.hits = 20;
    s.tally.perfects = 20;
    s.tally.tricks = 4;
    s.tally.combo = 60;
    s.tally.score = 7200;
    marchingSheep(s, 9, -1);
    if (miss) resolveTap(s, 1);
    assert.equal(s.tally.coins, miss ? 10 : 0);
    assert.equal(s.tally.combo, 60);
    gradeLevel(s);
    assert.equal(s.rank, 'S');
    assert.equal(s.tally.style, 3);
    assert.equal(s.tally.score, miss ? 255200 : 267200);
    assert.equal(s.tally.coins, miss ? 344 : 346);
  }
});

void test('a wig buys one grade and pays only the marks above 25 even after many misses', () => {
  for (const whiffs of [0, 2, 30]) {
    const s = stageWave(13);
    s.mods = modsFor(['wig']);
    s.tally.whiffs = whiffs;
    gradeLevel(s);
    assert.equal(s.rank, 'B');
    assert.equal(s.tally.style, 1);
    assert.equal(s.tally.coins, whiffs ? 10 : 20);
    assert.equal(s.tally.score, whiffs ? 0 : 20000);
  }
});

void test('nineteen perfect kicks out of twenty keep the final whole mark and pass the exact B and A cutoffs', () => {
  for (const [hurts, tricks, whiffs, marks, grade, points, coins] of [
    [0, 0, 0, 62, 'A', 148000, 96],
    [3, 1, 0, 38, 'B', 52000, 36],
    [1, 4, 3, 58, 'A', 132000, 88],
  ] as const) {
    const s = stageWave(13);
    s.tally.hits = 20;
    s.tally.perfects = 19;
    s.tally.hurts = hurts;
    s.tally.tricks = tricks;
    s.tally.whiffs = whiffs;
    assert.equal(levelMarks(s), marks);
    gradeLevel(s);
    assert.equal(s.rank, grade);
    assert.equal(s.tally.score, points);
    assert.equal(s.tally.coins, coins);
  }
});
