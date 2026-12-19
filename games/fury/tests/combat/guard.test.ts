import assert from 'node:assert/strict';
import test from 'node:test';
import {
  nextSpecial,
  specialReady,
  specialCharge,
} from '../../src/sim/combat/charge';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { CONTACT, STRIKE } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { chargedWave, marchingSheep, playButtons } from './entrants';

function ready(uses = 1) {
  const s = chargedWave(uses);
  marchingSheep(s, 10, -1);
  return s;
}

function until(s: FuryState, tick: number) {
  while (s.step < tick && s.phase !== 'dead') playButtons(s);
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
    playButtons(s, 'S');
    assert.equal(s.pony.hearts, hearts);
    const end = s.step + duration;
    until(s, end - 1);
    collision(s);
    playButtons(s);
    assert.equal(s.meter.special, undefined);
    until(s, end + 118);
    collision(s);
    playButtons(s);
    assert.equal(s.tally.hurts, 0);
    assert.equal(s.tally.lastSpecial?.uses, uses + 1);
    collision(s);
    playButtons(s);
    assert.equal(s.pony.hearts, hearts - 1);
    assert.equal(s.tally.hurts, 1);
  }
});

void test('an empty special reserves its cost until a save spends the original twenty once and keeps every fresh kick', () => {
  const s = ready();
  playButtons(s, 'S');
  until(s, 1 + SPECIAL_TICKS.dung);
  assert.equal(specialReady(s), false);
  assert.equal(specialCharge(s), 0);
  marchingSheep(s, s.time, -1);
  playButtons(s, 'L');
  assert.equal(s.tally.hits, 41);
  s.pony.helmet = true;
  for (let n = 0; n < 3; n++) {
    collision(s);
    playButtons(s);
  }
  assert.equal(s.pony.helmet, true);
  assert.equal(s.tally.hurts, 0);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 40, uses: 2 });
  assert.equal(specialReady(s), false);
  assert.equal(specialCharge(s), 1);
  assert.notEqual(nextSpecial(s), 'dung');
  assert.equal(
    playButtons(s, 'S').some((e) => e.type === 'special'),
    false,
  );
});

void test('an untouched guard expires with no charge spent and never shortens an existing recovery', () => {
  const s = ready();
  s.pony.invuln = 9;
  playButtons(s, 'S');
  until(s, 1 + SPECIAL_TICKS.dung + 120);
  assert.equal(s.pony.invuln, 9);
  assert.equal(specialCharge(s), 20);
  assert.equal(specialReady(s), false);
  marchingSheep(s, s.time + 0.06, 1);
  assert.deepEqual(
    playButtons(s).filter((ev) => ev.type === 'special'),
    [{ type: 'special', stage: 'ready', id: 'dung' }],
  );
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
    const events = playButtons(s, button);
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
  playButtons(s, 'S');
  for (const button of ['R', 'L', 'R', 'L', 'R', 'L'] as const) {
    assert.equal(
      playButtons(s, button).filter((e) => e.type === 'kick').length,
      1,
    );
  }
  assert.deepEqual(s.pony.locks, { '-1': 0, 1: 0 });
  until(s, SPECIAL_TICKS.dung);
  assert.equal(s.tally.whiffs, 0);
  assert.equal(s.tally.combo, 4);
  playButtons(s, 'L');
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
  playButtons(s, 'S');
  until(s, at - 1);
  assert.equal(foe.hp, 8);
  const events = answer ? playButtons(s, 'R') : playButtons(s);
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
  playButtons(s, 'S');
  until(s, SPECIAL_TICKS.dung - 2);
  marchingSheep(s, s.time, 1);
  playButtons(s, 'R');
  playButtons(s, 'R');
  assert.equal(s.tally.hits, 41);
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

void test('a paid Dung Fu press protects a following empty hoof on its very first tick and the next tap connects', () => {
  for (const taps of [['R'], ['L', 'R'], ['R', 'L']] as const) {
    const s = ready();
    s.tally.combo = 11;
    const cast = playButtons(s, 'S', ...taps, 'S');
    assert.deepEqual(
      cast.filter((ev) => ev.type === 'special'),
      [{ type: 'special', stage: 'fire', id: 'dung' }],
    );
    assert.equal(s.tally.combo, 11);
    assert.equal(s.tally.whiffs, 0);
    assert.deepEqual(s.pony.locks, { '-1': 0, 1: 0 });
    assert.equal(s.pony.aim, taps.at(-1) === 'L' ? -1 : 1);
    assert.equal(cast.filter((e) => e.type === 'kick').length, taps.length);
    until(s, 7);
    const next = marchingSheep(s, s.time, 1);
    const hit = playButtons(s, 'R').find((e) => e.type === 'hit');
    assert.equal(hit?.uid, next.uid);
    assert.equal(hit?.source, undefined);
    assert.equal(s.tally.combo, 12);
    assert.equal(s.pony.queued[1], null);
    assert.deepEqual(s.tally.lastSpecial, { atHit: 40, uses: 2 });
  }
});

void test('an earlier miss, a short charge and an Assquake still charge the normal miss on the launch tick', () => {
  const late = ready();
  playButtons(late, 'L', 'S', 'R');
  assert.equal(late.meter.special?.id, 'dung');
  assert.equal(late.tally.whiffs, 1);
  assert.ok(late.pony.locks[-1] > late.time);
  assert.equal(late.pony.locks[1], 0);
  const short = ready();
  short.tally.hits--;
  playButtons(short, 'S', 'R');
  assert.equal(short.meter.special, undefined);
  assert.equal(short.tally.whiffs, 1);
  assert.ok(short.pony.locks[1] > short.time);
  const quake = ready(0);
  playButtons(quake, 'S', 'R');
  assert.equal(quake.meter.special?.id, 'quake');
  assert.equal(quake.tally.whiffs, 1);
  assert.ok(quake.pony.locks[1] > quake.time);
});
