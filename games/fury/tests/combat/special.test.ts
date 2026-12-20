import assert from 'node:assert/strict';
import test from 'node:test';
import {
  specialCharge,
  specialReady,
  nextSpecial,
} from '../../src/sim/combat/charge';
import { GUARD_TICKS, SPECIAL_TICKS } from '../../src/sim/combat/special';
import { furySim, type FuryAction } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { marchingSheep } from './entrants';

function fight(hits = 20) {
  const s = createFury({ seed: 1 });
  s.phase = 'wave';
  s.stop = 29;
  s.tally.hits = hits;
  s.tally.drawnSpecial = 'quake';
  marchingSheep(s, 6, -1);
  s.events.length = 0;
  return s;
}

function play(s: FuryState, ...actions: FuryAction[]) {
  const out: FuryEvent[] = [];
  furySim.step(s, actions, out);
  return out;
}

function advance(s: FuryState, count: number) {
  for (let i = 0; i < count; i += 1) play(s);
}

void test('a twentieth connected kick at level thirty earns Assquake once, a whiff and a subsequent hit leave it banked', () => {
  const s = fight(19);
  assert.deepEqual(
    play(s, 'S', 'R').map((e) => e.type),
    ['kick'],
  );
  assert.equal(specialCharge(s), 19);
  assert.equal(specialReady(s), false);
  assert.equal(s.tally.whiffs, 1);
  marchingSheep(s, 0.15, -1);
  const twentieth = play(s, 'L');
  assert.deepEqual(
    twentieth.filter((e) => e.type === 'special'),
    [{ type: 'special', stage: 'ready', id: 'quake' }],
  );
  assert.equal(specialReady(s), true);
  advance(s, 30);
  marchingSheep(s, 0.41, 1);
  const subsequent = play(s, 'R');
  assert.equal(subsequent.filter((e) => e.type === 'special').length, 0);
  assert.equal(s.tally.hits, 21);
  assert.equal(specialCharge(s), 20);
});

void test('a pressed special after kick twenty fires on that tick, before it stays unearned', () => {
  for (const before of [false, true]) {
    const s = fight(19);
    marchingSheep(s, 0.15, 1);
    marchingSheep(s, 0, -1);
    const events = before ? play(s, 'S', 'R') : play(s, 'R', 'S', 'S');
    assert.equal(
      events.filter((e) => e.type === 'special' && e.stage === 'fire').length,
      before ? 0 : 1,
    );
    assert.equal(s.tally.kills, before ? 1 : 2);
    assert.equal(s.tally.hits, 20);
    assert.equal(specialCharge(s), before ? 20 : 0);
    assert.equal(s.pony.locks[-1], 0);
  }
});

void test('a double kick and a special can land together, credit both kicks and leave both queues free', () => {
  const s = fight();
  marchingSheep(s, 0.15, 1);
  marchingSheep(s, 0.15, -1);
  const forecast = nextSpecial(s, 1);
  const extra = marchingSheep(s, 0.8, 1);
  extra.hard = true;
  const events = play(s, 'S', 'L', 'R');
  assert.deepEqual(
    events.filter((e) => e.type === 'kick').map((e) => e.side),
    [-1, 1],
  );
  assert.equal(s.tally.hits, 22);
  assert.deepEqual(s.pony.queued, { '-1': null, '1': null });
  advance(s, 25);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 20, uses: 1 });
  assert.equal(s.tally.kills, 3);
  assert.equal(specialCharge(s), 2);
  assert.equal(nextSpecial(s), forecast);
  assert.notEqual(forecast, 'quake');
  assert.equal(s.tally.combo, 2);
});

void test('Assquake catches tin hats on both sides, leaves VIPs untouched and costs no other power', () => {
  const s = fight(23);
  s.meter.until = 8;
  s.meter.armed = true;
  s.meter.meter = 1;
  s.tape = [1, 1];
  const vip = marchingSheep(s, 0, 1);
  vip.kind = 'vip';
  for (const side of [-1, 1] as const) marchingSheep(s, 0, side).hard = true;
  const events = play(s, 'S', 'S', 'S');
  assert.equal(s.tally.kills, 2);
  assert.equal(s.enemies.includes(vip), true);
  assert.deepEqual(
    events.filter((e) => e.type === 'kill').map((e) => e.cause),
    ['special', 'special'],
  );
  assert.equal(s.meter.until, 8);
  assert.equal(s.meter.armed, true);
  assert.equal(s.meter.meter, 1);
  assert.equal(s.tally.hits, 23);
  assert.equal(s.tally.whiffs, 0);
  assert.deepEqual(s.tape, [1, 1]);
  assert.deepEqual(s.pony.locks, { '-1': 0, '1': 0 });
  assert.equal(specialCharge(s), 0);
});

void test('pressing Special on an empty lane returns the charge after cover expires and reopens against the next threat', () => {
  const s = fight();
  play(s, 'S');
  advance(s, SPECIAL_TICKS.quake - 1);
  assert.equal(specialReady(s), false);
  const out = play(s);
  assert.equal(specialReady(s), false);
  assert.equal(specialCharge(s), 0);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(s.meter.special, undefined);
  assert.equal(out.filter((e) => e.type === 'special').length, 0);
  advance(s, GUARD_TICKS);
  assert.equal(specialCharge(s), 20);
  assert.equal(specialReady(s), false);
  marchingSheep(s, s.time, 1);
  assert.deepEqual(
    play(s).filter((e) => e.type === 'special'),
    [{ type: 'special', stage: 'ready', id: 'quake' }],
  );
  assert.equal(specialReady(s), true);
  assert.equal(nextSpecial(s), 'quake');
});

void test('Dung Fu catches a late arrival inside the returning fists immediately and cannot hit a shoved tank twice', () => {
  const s = fight(40);
  s.tally.lastSpecial = { uses: 1, atHit: 20 };
  s.tally.drawnSpecial = 'dung';
  const forecast = nextSpecial(s, 1);
  const tank = marchingSheep(s, 1.06, 1);
  tank.hp = 6;
  tank.kind = 'tank';
  play(s, 'S');
  assert.equal(tank.hp, 6);
  advance(s, 70);
  assert.equal(tank.hp, 4);
  const late = marchingSheep(s, s.time + 0.27, -1);
  assert.deepEqual(
    play(s)
      .filter((e) => e.type === 'kill')
      .map((e) => e.uid),
    [late.uid],
  );
  advance(s, 35);
  assert.equal(s.enemies.includes(late), false);
  assert.equal(tank.hp, 4);
  assert.equal(s.tally.hurts, 0);
  assert.deepEqual(s.meter.special?.caught, [tank.uid, late.uid]);
  assert.equal(nextSpecial(s), forecast);
  assert.notEqual(forecast, 'dung');
});

void test('Meat Copter protects both sides over time, ends at 1.3 seconds and draws a different move', () => {
  const s = fight(60);
  s.tally.lastSpecial = { uses: 2, atHit: 40 };
  s.tally.drawnSpecial = 'copter';
  const forecast = nextSpecial(s, 1);
  marchingSheep(s, 0, 1);
  marchingSheep(s, 1.6, -1);
  // This one first crosses the fully extended rotor on the tick it stops.
  const spared = marchingSheep(s, 2.165, 1);
  play(s, 'S');
  assert.equal(s.tally.kills, 1);
  advance(s, SPECIAL_TICKS.copter);
  assert.equal(SPECIAL_TICKS.copter * STEP, 1.3);
  assert.equal(s.tally.kills, 2);
  assert.equal(s.enemies.includes(spared), true);
  assert.equal(s.meter.special, undefined);
  assert.equal(nextSpecial(s), forecast);
  assert.notEqual(forecast, 'copter');
  assert.equal(s.tally.lastSpecial?.uses, 3);
});

void test('Meat Copter catches a line of sheep ahead of ten alternating Long Legs taps a second', () => {
  const s = createFury({ seed: 1000, perks: ['beater', 'long'] });
  s.phase = 'wave';
  s.tally.hits = 184;
  s.tally.drawnSpecial = 'copter';
  s.tally.lastSpecial = { uses: 8, atHit: 164 };
  marchingSheep(s, 6, -1);
  // First of 23 refunded launches in the level three and four playtest.
  const flock = [
    marchingSheep(s, 86 * STEP, 1),
    marchingSheep(s, 133 * STEP, -1),
    marchingSheep(s, 179 * STEP, 1),
  ] as const;
  for (const sheep of flock) sheep.v = 204;
  const taps = [3, 16, 27, 39, 52, 65, 78, 90];
  const events = play(s, 'S');
  for (let tick = 1; tick <= 90; tick += 1) {
    const press = taps.indexOf(tick);
    if (press === -1) events.push(...play(s));
    else events.push(...play(s, press % 2 === 0 ? 'L' : 'R'));
  }
  const [front, opposite, back] = flock;
  assert.deepEqual(s.meter.special?.caught, [
    front.uid,
    back.uid,
    opposite.uid,
  ]);
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'kill' ? [[e.uid, e.cause]] : [])),
    [
      [front.uid, 'special'],
      [back.uid, 'drive'],
      [opposite.uid, 'special'],
    ],
  );
  assert.deepEqual(s.tally.lastSpecial, { uses: 9, atHit: 184 });
  assert.equal(s.tally.hurts, 0);
});

void test('a special touches only a lunging boss and takes one hit point per boss', () => {
  const s = fight();
  const boss = marchingSheep(s, 0, 1);
  boss.kind = 'boss';
  boss.hp = 8;
  boss.next = 10;
  boss.path = { type: 'hold', d: 250 };
  s.phase = 'boss';
  play(s, 'S');
  advance(s, 45);
  assert.equal(boss.hp, 8);
  boss.path = { type: 'lunge', d: 250, span: 0.45 };
  boss.at = s.time + 0.12;
  play(s);
  assert.equal(boss.hp, 7);
  assert.deepEqual(boss.path, { type: 'hold', d: 250 });
  boss.path = { type: 'lunge', d: 250, span: 0.45 };
  play(s);
  assert.equal(boss.hp, 7);
});

void test('a banked move waits through intro, lull, clear, pick, travel and death', () => {
  for (const phase of [
    'intro',
    'lull',
    'clear',
    'pick',
    'travel',
    'dead',
  ] as const) {
    const s = fight();
    s.phase = phase;
    const events = play(s, 'S');
    assert.equal(events.filter((e) => e.type === 'special').length, 0, phase);
    assert.equal(specialCharge(s), 20, phase);
    assert.equal(s.meter.special, undefined, phase);
  }
});

void test('one kick fills a quarter tooth and only the twentieth connected kick can buy a special', () => {
  const s = fight(0);
  // Keep AUTO from replacing the twentieth kick with a cannon shot.
  s.mods.furyGain = 0;
  for (let i = 1; i <= 20; i++) {
    marchingSheep(s, s.time + 0.025, 1);
    const events = play(s, 'R', 'S', 'S');
    const signals = events.flatMap((event) =>
      event.type === 'special' ? [event.stage] : [],
    );
    assert.equal(s.tally.hits, i);
    assert.deepEqual(signals, i === 20 ? ['ready', 'fire'] : []);
    assert.equal(specialCharge(s), i === 20 ? 0 : i);
    advance(s, 30);
  }
});
