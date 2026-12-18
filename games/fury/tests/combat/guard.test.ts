import assert from 'node:assert/strict';
import test from 'node:test';
import {
  nextSpecial,
  specialReady,
  specialCharge,
} from '../../src/sim/combat/charge';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { furySim, type FuryAction } from '../../src/sim/def';
import { CONTACT, STRIKE } from '../../src/sim/tuning';
import type { FuryState, FuryEvent } from '../../src/sim/types/types';
import { marchingSheep } from './entrants';

function ready(uses = 1) {
  const s = furySim.create({ seed: 11 }, []);
  s.phase = 'wave';
  s.tally.hits = (uses + 1) * 5;
  if (uses) s.tally.lastSpecial = { atHit: uses * 5, uses };
  marchingSheep(s, 10, -1);
  return s;
}

function play(s: FuryState, ...input: FuryAction[]) {
  const events: FuryEvent[] = [];
  furySim.step(s, input, events);
  return events;
}

function until(s: FuryState, tick: number) {
  while (s.step < tick && s.phase !== 'dead') play(s);
}

function collision(s: FuryState) {
  return marchingSheep(s, s.time - 0.26, 1);
}

void test('every special defends through one extra second then a new hit costs one heart on the first unprotected tick', () => {
  for (let uses = 0; uses < 3; uses++) {
    const s = ready(uses);
    const duration = SPECIAL_TICKS[nextSpecial(s)];
    const hearts = s.pony.hearts;
    collision(s);
    play(s, 'S');
    assert.equal(s.pony.hearts, hearts);
    const end = s.step + duration;
    until(s, end - 1);
    collision(s);
    play(s);
    assert.equal(s.meter.special, undefined);
    until(s, end + 118);
    collision(s);
    play(s);
    assert.equal(s.tally.hurts, 0);
    assert.equal(s.tally.lastSpecial?.uses, uses + 1);
    collision(s);
    play(s);
    assert.equal(s.pony.hearts, hearts - 1);
    assert.equal(s.tally.hurts, 1);
  }
});

void test('an empty special refunds until its guard saves a hit, then spends the original five once and keeps every fresh kick', () => {
  const s = ready();
  play(s, 'S');
  until(s, 1 + SPECIAL_TICKS.dung);
  assert.equal(specialReady(s), true);
  marchingSheep(s, s.time, -1);
  play(s, 'L');
  assert.equal(s.tally.hits, 11);
  s.pony.helmet = true;
  for (let n = 0; n < 3; n++) {
    collision(s);
    play(s);
  }
  assert.equal(s.pony.helmet, true);
  assert.equal(s.tally.hurts, 0);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 10, uses: 2 });
  assert.equal(specialReady(s), false);
  assert.equal(specialCharge(s), 1);
  assert.equal(nextSpecial(s), 'copter');
  assert.equal(
    play(s, 'S').some((e) => e.type === 'special'),
    false,
  );
});

void test('an untouched guard expires with no charge spent and never shortens an existing recovery', () => {
  const s = ready();
  s.pony.invuln = 9;
  play(s, 'S');
  until(s, 1 + SPECIAL_TICKS.dung + 120);
  assert.equal(s.pony.invuln, 9);
  assert.equal(specialReady(s), true);
  assert.equal(nextSpecial(s), 'dung');
  assert.equal(s.tally.lastSpecial?.uses, 1);
});

void test('a tank shoved off the line on the contact tick stays in play without hurting Buttercup or eating the guard', () => {
  for (const button of ['R', 'S'] as const) {
    const s = ready();
    const tank = collision(s);
    tank.kind = 'tank';
    tank.hp = 6;
    tank.maxHp = 6;
    const events = play(s, button);
    assert.equal(events.filter((e) => e.type === 'hit').length, 1);
    assert.equal(tank.hp, button === 'R' ? 5 : 4);
    assert.ok(tank.d <= CONTACT);
    assert.equal(s.tally.hurts, 0);
    assert.equal(s.enemies.includes(tank), true);
    until(s, 20);
    assert.ok(tank.d > STRIKE);
    assert.equal(s.tally.hurts, 0);
  }
});

void test('Dung Fu lets six nervous taps through without locking a leg or breaking a streak, then the first ordinary miss counts', () => {
  const s = ready();
  s.tally.combo = 4;
  s.pony.excused[1] = 1;
  play(s, 'S');
  for (const button of ['R', 'L', 'R', 'L', 'R', 'L'] as const) {
    assert.equal(play(s, button).filter((e) => e.type === 'kick').length, 1);
  }
  assert.deepEqual(s.pony.locks, { '-1': 0, 1: 0 });
  until(s, SPECIAL_TICKS.dung);
  assert.equal(s.tally.whiffs, 0);
  assert.equal(s.tally.combo, 4);
  play(s, 'L');
  assert.equal(s.tally.whiffs, 1);
  assert.equal(s.tally.combo, 0);
});

function counter(opponent: 'boss' | 'shot', answer: boolean, at = 60) {
  const s = ready();
  s.phase = 'boss';
  const foe = marchingSheep(s, 0.5, 1);
  foe.kind = 'boss';
  foe.actor = 'diva';
  foe.hp = 8;
  foe.maxHp = 8;
  foe.count = 1;
  foe.next = 10;
  foe.path = { type: 'lunge', span: 0.45, d: 250 };
  foe.v = 158 / 0.45;
  if (opponent === 'shot') {
    foe.path = { type: 'hold', d: 250 };
    const shot = marchingSheep(s, 0.5, 1);
    shot.kind = 'shot';
    shot.owner = foe.uid;
  }
  play(s, 'S');
  until(s, at - 1);
  assert.equal(foe.hp, 8);
  const events = answer ? play(s, 'R') : play(s);
  until(s, 110);
  assert.equal(s.tally.hurts, 0);
  assert.equal(foe.hp, opponent === 'boss' && answer ? 6 : 7);
  return { s, events };
}

void test('an early Dung Fu buck and a last-instant hoof own the counter throughout the real strike window', () => {
  for (const at of [47, 88, 92]) {
    const { s, events } = counter('boss', true, at);
    assert.equal(s.tally.perfects, 1);
    assert.equal(events.find((e) => e.type === 'hit')?.source, undefined);
    assert.equal(s.tally.lastSpecial?.uses, 2);
  }
});

void test('a kick buffered behind real contact on the last Dung Fu tick keeps its miss protection on release', () => {
  const s = ready();
  play(s, 'S');
  until(s, SPECIAL_TICKS.dung - 2);
  marchingSheep(s, s.time, 1);
  play(s, 'R');
  play(s, 'R');
  assert.equal(s.tally.hits, 11);
  assert.equal(s.pony.queued[1]?.bided, false);
  until(s, SPECIAL_TICKS.dung + 10);
  assert.equal(s.tally.combo, 1);
  assert.equal(s.tally.whiffs, 0);
  assert.equal(s.pony.queued[1], null);
});

void test('on a boss lunge or pitch Dung Fu lets the player land a perfect counter before intervening', () => {
  for (const kind of ['boss', 'shot'] as const) {
    const { s, events } = counter(kind, true);
    assert.equal(
      events.some((e) => e.type === 'kick' && e.grade === 'perfect'),
      true,
    );
    assert.equal(s.tally.perfects, 1);
    assert.equal(s.tally.lastSpecial?.uses, 2);
  }
});

void test('without a kick Dung Fu catches a charge inside its fists and bats an incoming round back at the boss', () => {
  for (const kind of ['boss', 'shot'] as const) {
    const { s } = counter(kind, false);
    assert.equal(s.tally.lastSpecial?.uses, 2);
    assert.equal(s.tally.perfects, 0);
    assert.equal(s.meter.special?.caught.length, 1);
  }
});
