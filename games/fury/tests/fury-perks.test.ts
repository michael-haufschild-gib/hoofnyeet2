import assert from 'node:assert/strict';
import test from 'node:test';
import { explode } from '../src/sim/combat/blast';
import { autoInSight } from '../src/sim/combat/supers';
import { rankFor } from '../src/sim/gear/rank';
import { nextBribe } from '../src/sim/gear/loot';
import { PERKS, perkOffer } from '../src/sim/gear/perks';
import { PERK_IDS, type PerkId } from '../src/sim/types/perk-ids';
import { createFury, rerollPerks, stepFury, tapFury } from '../src/sim/sim';
import { rampage } from '../src/sim/combat/slay';
import { REACH } from '../src/sim/tuning';
import type { FuryEvent, FuryState } from '../src/sim/types/types';
import { playFury, stepOnce } from './support/fury-bot';

/** Whiffs in a row that still make the next lockout longer. */
const WHIFFS_COUNTED = 3;

function runWith(perks: PerkId[], stop = 3): FuryState {
  const tally = createFury({ seed: 5 }).tally;
  const resume = { seed: 5, stop, tries: 0, perks, tally };
  return createFury({ seed: 5, resume });
}

/** Steps until an attacker on some side is `d` or nearer, and returns it. */
function waitFor(s: FuryState, d: number) {
  for (let i = 0; i < 4000; i += 1) {
    const near = s.enemies.find(
      (e) => e.d <= d && e.path.type === 'march' && e.kind === 'grunt',
    );
    if (near) return near;
    stepFury(s);
    s.events.length = 0;
  }
  throw new Error('nobody came');
}

function seen(s: FuryState, type: FuryEvent['type']) {
  return s.events.filter((event) => event.type === type).length;
}

void test('every perk has an icon name of its own and a blurb', () => {
  const ids = PERKS.map((perk) => perk.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const perk of PERKS) assert.ok(perk.blurb.length > 10, perk.id);
});

void test('the catalogue holds one perk for each id the save checks, in the same order', () => {
  assert.deepEqual(
    PERKS.map((perk) => perk.id),
    [...PERK_IDS],
  );
});

void test('a season ticket puts four perks on the table', () => {
  const roll = () => 0.5;
  assert.equal(perkOffer([], roll).length, 3);
  const s = runWith(['discount']);
  assert.equal(s.mods.choices, 4);
  assert.equal(perkOffer(s.perks, roll, s.mods.choices).length, 4);
});

void test('an aftershock goes off once and only once', () => {
  const s = runWith(['aftershock']);
  explode(s, 1, 300, 100);
  assert.equal(s.strikes.length, 1);
  for (let i = 0; i < 120; i += 1) stepFury(s);
  assert.equal(seen(s, 'blast'), 2);
  assert.equal(s.strikes.length, 0);
});

void test('a photocopied super arms itself a second time, not a third', () => {
  const s = runWith(['carbon']);
  s.meter.meter = 1;
  s.meter.armed = true;
  const weapon = s.meter.weapon;
  tapFury(s, 1);
  stepOnce(s);
  assert.equal(s.meter.armed, true);
  assert.equal(s.meter.copyAt, 0);
  playFury(s, (state) => state.phase === 'wave' && autoInSight(state, 1), 2);
  assert.equal(s.step, 159);
  tapFury(s, 1);
  stepOnce(s);
  assert.equal(s.meter.armed, false);
  for (let i = 0; i < 240 && !s.meter.armed; i += 1) stepFury(s);
  assert.equal(s.meter.armed, true);
  assert.equal(s.meter.weapon, weapon);
  tapFury(s, -1);
  stepOnce(s);
  for (let i = 0; i < 240; i += 1) stepFury(s);
  assert.equal(s.meter.armed, false);
  assert.equal(s.meter.used, 1);
});

void test('spare eyes hold an early kick until it can land', () => {
  const eager = runWith(['eyes'], 4);
  const victim = waitFor(eager, REACH + 40);
  const before = eager.tally.whiffs;
  tapFury(eager, victim.side);
  stepFury(eager);
  assert.equal(eager.pony.queued[victim.side]?.bided, true);
  for (let i = 1; i < 60; i += 1) stepFury(eager);
  assert.equal(eager.tally.whiffs, before);
  assert.equal(eager.tally.hits, 1);

  const blind = runWith([], 4);
  const other = waitFor(blind, REACH + 40);
  tapFury(blind, other.side);
  stepOnce(blind);
  assert.equal(blind.tally.whiffs, 1);
});

void test('jelly legs keep the combo through a whiff and insurance pays for it', () => {
  const s = runWith(['trifle', 'salvage']);
  waitFor(s, 400);
  s.tally.combo = 12;
  const coins = s.tally.coins;
  tapFury(s, 1);
  stepOnce(s);
  assert.equal(s.tally.whiffs, 1);
  assert.equal(s.tally.combo, 12);
  assert.equal(s.tally.coins, coins + 5);
});

/** Whiffs `count` times in a row with the right leg and returns how long each locked it. */
function whiffLocks(s: FuryState, count: number) {
  const locks: number[] = [];
  for (let i = 0; i < count; i += 1) {
    while (s.time < s.pony.locks[1]) stepFury(s);
    tapFury(s, 1);
    stepFury(s);
    locks.push(s.pony.locks[1] - s.time);
  }
  return locks;
}

void test('a run of whiffs deep into the route costs the same short lockout every time, and a clean kick resets the run', () => {
  const s = runWith([], 8);
  const locks = whiffLocks(s, 4);
  for (const lock of locks) assert.ok(lock > 0 && lock <= 0.12, 'lock ' + lock);
  const [one = 0, , , four = 0] = locks;
  assert.ok(Math.abs(four - one) < 0.01, 'no lock grows with the run');
  assert.equal(s.pony.whiffs, WHIFFS_COUNTED);
  playFury(s, () => s.pony.whiffs === 0, 4000);
  assert.equal(s.pony.whiffs, 0);
});

void test('a whiff with the right leg leaves the left leg free to kick on the very next step', () => {
  const s = runWith([], 8);
  whiffLocks(s, 1);
  assert.ok(s.time < s.pony.locks[1]);
  assert.equal(s.pony.locks[-1] <= s.time, true);
  tapFury(s, -1);
  stepFury(s);
  assert.equal(s.pony.lastKick.side, -1);
  assert.equal(s.pony.lastKick.at, s.time);
});

void test('a panic flush buys three beats of safety, and a ghost twice the mercy', () => {
  const plain = runWith([]);
  for (let i = 0; i < 4000 && plain.tally.hurts === 0; i += 1) stepFury(plain);
  const mercy = plain.pony.invuln - plain.time;
  const flushed = runWith(['flush']);
  for (let i = 0; i < 4000 && flushed.tally.hurts === 0; i += 1)
    stepFury(flushed);
  const longer = flushed.pony.invuln - flushed.time;
  assert.ok(Math.abs(longer - mercy - flushed.grid.beat * 3) < 0.02);
  const ghost = runWith(['ghostly']);
  for (let i = 0; i < 4000 && ghost.tally.hurts === 0; i += 1) stepFury(ghost);
  assert.ok(Math.abs(ghost.pony.invuln - ghost.time - mercy * 2) < 0.02);
});

void test('a Wedding Crasher opens each new level with bare hooves until a kick lands', () => {
  const s = runWith(['vows']);
  playFury(s, () => s.phase === 'wave', 2000);
  assert.equal(s.tally.hits, 0);
  assert.equal(rampage(s), false);
  assert.equal(s.meter.rage, 0);
});

void test('the taxman takes a third of a boss', () => {
  const plain = runWith([], 6);
  const taxed = runWith(['auditor'], 6);
  const bossOf = (s: FuryState) => {
    playFury(s, () => s.phase === 'boss' || s.phase === 'dead', 40000);
    return s.enemies.find((e) => e.kind === 'boss');
  };
  const full = bossOf(plain)?.maxHp ?? 0;
  const cut = bossOf(taxed)?.maxHp ?? 0;
  assert.ok(full > 0 && cut > 0);
  assert.equal(cut, Math.round(full * 0.67));
});

void test('whatever hurts a spiked pony explodes, and pain fills the meter', () => {
  const s = runWith(['spikes', 'valve']);
  for (let i = 0; i < 4000 && s.tally.hurts === 0; i += 1) stepFury(s);
  assert.equal(s.tally.hurts, 1);
  assert.ok(seen(s, 'blast') >= 1);
  assert.ok(s.meter.meter >= 0.5);
});

/** Plays the first level to its perk pick, then hands the run `coins`. */
function atPick(s: FuryState, coins: number) {
  playFury(s, () => s.phase === 'clear', 4000);
  for (let i = 0; i < 600 && s.phase === 'clear'; i += 1) stepFury(s);
  assert.equal(s.phase, 'pick');
  s.tally.coins = coins;
  return s;
}

void test('a reroll costs coins, doubles in price and changes the offer', () => {
  const s = atPick(runWith([], 0), 25);
  const first = [...s.offer];
  assert.equal(nextBribe(s)?.cost, 10);
  assert.equal(rerollPerks(s), true);
  assert.equal(s.tally.coins, 15);
  assert.notDeepEqual(s.offer, first);
  assert.equal(nextBribe(s)?.cost, 20);
  assert.equal(rerollPerks(s), false);
  assert.equal(s.tally.coins, 15);
});

void test('a reroll asked for at the pick raises a reroll event saying whether it was paid, and none elsewhere', () => {
  const s = runWith([], 0);
  assert.equal(rerollPerks(s), false);
  assert.deepEqual(
    stepOnce(s).filter((ev) => ev.type === 'reroll'),
    [],
  );
  atPick(s, 25);
  s.events.length = 0;
  rerollPerks(s);
  rerollPerks(s);
  const rerolls = s.events.filter((ev) => ev.type === 'reroll');
  assert.deepEqual(rerolls, [
    { type: 'reroll', paid: true },
    { type: 'reroll', paid: false },
  ]);
});

void test('rank thresholds still read S, A, B, C', () => {
  assert.deepEqual([80, 60, 40, 10].map(rankFor), ['S', 'A', 'B', 'C']);
});
