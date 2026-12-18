import assert from 'node:assert/strict';
import test from 'node:test';
import { stepContacts } from '../../src/sim/combat/contact';
import { resolveTap } from '../../src/sim/combat/kick';
import { placeEnemy } from '../../src/sim/combat/paths';
import { gradeLevel } from '../../src/sim/gear/rank';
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

void test('judges triple the style premium after the first circuit while a C still earns one coin', () => {
  for (const level of [12, 13, 60]) {
    const purse = [];
    for (const perfects of [0, 84, 94, 100]) {
      const s = stageWave(level);
      s.tally.hits = 100;
      s.tally.perfects = perfects;
      s.tally.tricks = perfects === 100 ? 2 : 0;
      gradeLevel(s);
      const event = s.events.find((e) => e.type === 'rank');
      assert.equal(event?.coins, s.tally.coins);
      purse.push(s.tally.coins);
    }
    assert.deepEqual(purse, level === 12 ? [1, 4, 8, 15] : [1, 10, 22, 43]);
  }
});
