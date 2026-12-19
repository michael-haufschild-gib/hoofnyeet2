import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveTap } from '../../src/sim/combat/kick';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { placeEnemy } from '../../src/sim/combat/paths';
import { startRampage, slay } from '../../src/sim/combat/slay';
import { unleash, stepSuper } from '../../src/sim/combat/supers';
import { resolveCombat } from '../../src/sim/combat/volley';
import { stepGadgets } from '../../src/sim/gear/gadgets';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryState, Side } from '../../src/sim/types/types';
import { marchingSheep } from '../combat/entrants';

function start() {
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.grid.beat = 0.25;
  s.grid.zero = 0;
  return s;
}

function advance(s: FuryState, seconds: number) {
  for (let n = 0; n < Math.round(seconds / STEP); n++) {
    s.time = ++s.step * STEP;
    for (const e of s.enemies) placeEnemy(e, s.time);
    stepSuper(s);
    stepMissiles(s);
    stepGadgets(s);
  }
}

function dinner(rubber: boolean) {
  const s = start();
  s.mods.rubber = rubber;
  const meal = marchingSheep(s, 0.32, 1);
  const first = marchingSheep(s, 1.63, -1);
  const spare = marchingSheep(s, 1.85, -1);
  unleash(s, 1);
  return { s, meal, first, spare };
}

void test('one Rubber Bones bale waits for its own meal, clears the pony and folds just one opposite sheep', () => {
  const { s, meal, first, spare } = dinner(true);
  advance(s, 0.4);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [first.uid, spare.uid],
  );
  assert.equal(s.missiles[0]?.uid, meal.uid);
  advance(s, 0.55);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [spare.uid],
  );
  assert.deepEqual(
    s.events.flatMap((e) => (e.type === 'bowled' ? [[e.source, e.uid]] : [])),
    [[meal.uid, first.uid]],
  );
  assert.equal(s.missiles.length, 0);
  const dry = dinner(false);
  advance(dry.s, 1);
  assert.equal(dry.s.enemies.length, 2);
});

void test('a late arrival still feeds the moving chipper after the next weapon is armed and skips the bank and VIP on the return', () => {
  const s = start();
  s.stop = 2;
  s.mods.rubber = true;
  unleash(s, -1);
  assert.equal(s.meter.weapon, 'vortex');
  advance(s, 0.34);
  const body = marchingSheep(s, 1, -1);
  const bank = marchingSheep(s, 1.62, 1);
  bank.kind = 'pinata';
  const guest = marchingSheep(s, 1.7, 1);
  guest.kind = 'vip';
  const last = marchingSheep(s, 2.1, 1);
  advance(s, 1.08);
  assert.deepEqual(
    s.enemies.map((e) => e.kind),
    ['pinata', 'vip'],
  );
  assert.deepEqual(
    s.events.flatMap((e) => (e.type === 'bowled' ? [[e.source, e.uid]] : [])),
    [[body.uid, last.uid]],
  );
});

function pack(side: Side, first: 'frog' | 'fridge') {
  const s = start();
  s.gadgets = [
    { id: 'fridge', level: 1, next: first === 'fridge' ? -1 : 0 },
    { id: 'frog', level: 2, next: first === 'frog' ? -1 : 0 },
  ];
  for (const at of [1.7, 1.97, 2.11]) marchingSheep(s, at, side);
  for (const at of [2, 2.5]) marchingSheep(s, at, side === 1 ? -1 : 1);
  return s;
}

void test('a ready fridge packs both MK2 frogs in either order and fires from one crew turn across the pony', () => {
  for (const first of ['frog', 'fridge'] as const)
    for (const side of [1, -1] as const) {
      const s = pack(side, first);
      stepGadgets(s);
      assert.deepEqual(
        s.events.flatMap((e) => (e.type === 'gadget' ? [e.id] : [])),
        ['fridge'],
      );
      assert.equal(s.crewAt, 8);
      assert.deepEqual(
        s.gadgets.map((g) => g.next),
        [11, 9],
      );
      assert.deepEqual(
        s.strikes.map((f) => [f.side, Math.round(1000 * f.at)]),
        [
          [side, 500],
          [-side, 800],
          [-side, 880],
        ],
      );
      assert.notEqual(s.strikes[1]?.d, s.strikes[2]?.d);
      advance(s, 0.75);
      assert.equal(s.enemies.filter((e) => e.side !== side).length, 2);
      advance(s, 0.2);
      assert.equal(s.enemies.filter((e) => e.side !== side).length, 0);
    }
});

void test('a frog still reloading or lacking an opposing lane keeps its place after a fridge falls', () => {
  for (const ready of [false, true]) {
    const s = pack(1, 'fridge');
    const frog = s.gadgets[1];
    if (!frog) throw new Error('Missing frogs');
    if (ready) s.enemies.splice(3);
    else frog.next = 2.2;
    stepGadgets(s);
    assert.deepEqual(
      s.strikes.map((f) => f.at),
      [0.5],
    );
    assert.equal(frog.next, ready ? 0 : 2.2);
  }
});

void test('one connected Rampage kick sends its hind legs through distant tin on the kicked side alone', () => {
  const s = start();
  startRampage(s, 9);
  const front = marchingSheep(s, 0.06, 1);
  const tin = marchingSheep(s, 1.5, 1);
  tin.hard = true;
  const left = marchingSheep(s, 1.5, -1);
  resolveTap(s, 1);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [tin.uid, left.uid],
  );
  advance(s, 0.36);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [left.uid],
  );
  assert.deepEqual(
    s.events.flatMap((e) => (e.type === 'kill' ? [[e.uid, e.cause]] : [])),
    [
      [front.uid, 'rampage'],
      [tin.uid, 'rampage'],
    ],
  );
  assert.equal(s.tally.hits, 1);
  assert.equal(s.meter.until, 9);
});

void test('a Rampage whiff still turns but cannot start a back row farm or fill the bank', () => {
  const s = start();
  startRampage(s, 9);
  const distant = marchingSheep(s, 1.6, -1);
  resolveTap(s, -1);
  advance(s, 0.4);
  assert.equal(s.pony.aim, -1);
  assert.equal(s.tally.hits, 0);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [distant.uid],
  );
});

function wheel() {
  const s = start();
  startRampage(s, 9);
  s.step = 1079;
  s.time = s.step * STEP;
  const body = marchingSheep(s, 9.1, -1);
  slay(s, body, 'rampage', 'perfect');
  s.step = 1080;
  s.time = s.step * STEP;
  return s;
}

void test('the hooves split the last passenger once into one real drive on each occupied side', () => {
  const s = wheel();
  marchingSheep(s, 10.15, -1);
  marchingSheep(s, 10.28, 1);
  resolveCombat(s);
  assert.deepEqual(
    s.missiles.map((e) => e.side),
    [-1, 1],
  );
  resolveCombat(s);
  assert.equal(s.missiles.length, 2);
  advance(s, 0.47);
  assert.equal(s.enemies.length, 0);
  assert.equal(s.tally.hits, 0);
  assert.deepEqual(
    s.events.flatMap((e) => (e.type === 'rampage' ? [e.on] : [])),
    [true, false],
  );
});

void test('the closing wheel skips prize pigs, VIPs, shots and bosses and sends no empty volley', () => {
  const s = wheel();
  for (const kind of ['vip', 'pinata', 'shot', 'boss'] as const)
    marchingSheep(s, 10.1, -1).kind = kind;
  marchingSheep(s, 10.1, 1);
  resolveCombat(s);
  assert.deepEqual(
    s.missiles.map((e) => e.side),
    [1],
  );
  advance(s, 0.45);
  assert.deepEqual(
    s.enemies.map((e) => e.kind),
    ['vip', 'pinata', 'shot', 'boss'],
  );
  const none = wheel();
  resolveCombat(none);
  assert.equal(none.missiles.length, 0);
});
