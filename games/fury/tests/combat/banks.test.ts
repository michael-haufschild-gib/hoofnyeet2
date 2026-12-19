import assert from 'node:assert/strict';
import test from 'node:test';
import { specialReady, specialCharge } from '../../src/sim/combat/charge';
import { sampleEnemy } from '../../src/sim/combat/paths';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { type FuryAction, furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { FuryEvent, FuryState, Side } from '../../src/sim/types/types';
import { marchingSheep } from './entrants';

function play(s: FuryState, ...actions: FuryAction[]) {
  const out: FuryEvent[] = [];
  furySim.step(s, actions, out);
  return out;
}

function bank(at = 0) {
  const s = createFury({ seed: 1000 });
  s.phase = 'wave';
  const pig = marchingSheep(s, at, -1);
  pig.kind = 'pinata';
  pig.actor = 'piggy';
  pig.flips = 5;
  s.events.length = 0;
  return { s, pig };
}

void test('an armed tap on a bank kicks out three coins and still shreds the queue behind it', () => {
  const { s, pig } = bank();
  const victim = marchingSheep(s, 1.6, -1);
  s.meter.armed = true;
  s.meter.meter = 1;
  const out = play(s, 'L');
  assert.deepEqual(
    out.filter((ev) => ev.type === 'kill').map((ev) => ev.uid),
    [victim.uid],
  );
  assert.equal(s.meter.sweep.chain, 1);
  assert.equal(s.tally.hits, 1);
  assert.equal(s.tally.coins, 3);
  assert.equal(pig.flips, 4);
  assert.equal(pig.path.type, 'arc');
});

void test('a bank entering a running nuke at the edge of the world gets its whole approach', () => {
  const { s, pig } = bank(2.34);
  s.meter.weapon = 'nuke';
  s.meter.sweep = { side: 0, until: 1.3, chain: 7 };
  for (let step = 0; step < 262; step += 1) play(s);
  assert.equal(s.enemies.includes(pig), true);
  assert.equal(s.tally.kills, 0);
  assert.equal(s.meter.sweep.chain, 7);
  assert.equal(pig.flips, 5);
  assert.equal(play(s, 'L').find((ev) => ev.type === 'flip')?.uid, pig.uid);
});

void test('finishing a Hoofnado or Riverdance on a bank keeps the toss and kills the other threat', () => {
  const tapes: [Side[], string][] = [
    [[1, 1, -1], 'nado'],
    [[1, -1, 1, -1, 1, -1, 1], 'riverdance'],
  ];
  for (const [tape, trick] of tapes) {
    const { s, pig } = bank();
    s.tape = tape;
    const enemy = marchingSheep(s, 1, 1);
    const out = play(s, 'L');
    assert.equal(out.find((ev) => ev.type === 'trick')?.id, trick);
    assert.deepEqual(
      out.filter((ev) => ev.type === 'kill').map((ev) => ev.uid),
      [enemy.uid],
    );
    assert.equal(pig.flips, 4);
    assert.equal(s.enemies.includes(pig), true);
  }
});

void test('a lone piggybank keeps a special banked and leaves the coins to earn', () => {
  const { s, pig } = bank(1);
  s.tally.hits = 5;
  assert.deepEqual(
    play(s, 'S').filter((e) => e.type === 'special'),
    [],
  );
  for (let t = 0; t < SPECIAL_TICKS.quake; t += 1) play(s);
  assert.equal(specialCharge(s), 5);
  assert.equal(specialReady(s), false);
  assert.equal(s.enemies.includes(pig), true);
  assert.equal(s.tally.coins, 0);
  assert.equal(s.tally.lastSpecial, undefined);
});

void test('all three specials spend on a real threat beside a bank without touching the bank', () => {
  for (const uses of [0, 1, 2]) {
    const { s, pig } = bank();
    s.tally.hits = 5 * (uses + 1);
    if (uses) s.tally.lastSpecial = { uses, atHit: 5 * uses };
    const enemy = marchingSheep(s, 0, 1);
    play(s, 'S');
    assert.deepEqual(s.meter.special?.caught, [enemy.uid]);
    assert.equal(s.enemies.includes(pig), true);
    assert.equal(s.tally.kills, 1);
  }
});

void test('a defibrillator revival clears threats and leaves an approaching bank harmless', () => {
  const { s, pig } = bank(0.2);
  s.pony.hearts = 1;
  s.pony.defib = true;
  marchingSheep(s, -0.27, 1);
  marchingSheep(s, 1.6, 1);
  const out = play(s);
  assert.equal(out.filter((ev) => ev.type === 'revive').length, 1);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [pig.uid],
  );
  for (let i = 0; i < 60; i += 1) play(s);
  assert.equal(s.enemies.length, 0);
  assert.equal(s.pony.hearts, 2);
  assert.equal(s.tally.coins, 0);
});

void test('each airborne re-kick takes off where the hoof met the bank and peaks at the same height', () => {
  const { s, pig } = bank();
  play(s, 'L');
  for (const press of ['R', 'L', 'R', 'L'] as const) {
    const flight = pig.path;
    assert.equal(flight.type, 'arc');
    const late = flight.at + flight.span * 0.8;
    while (
      s.time + STEP < late ||
      sampleEnemy(pig, (s.step + 1) * STEP, { ...pig }).y > 100
    )
      play(s);
    const from = sampleEnemy(pig, (s.step + 1) * STEP, { ...pig });
    assert.ok(from.y > 90 && from.y <= 100);
    const out = play(s, press);
    assert.equal(out.find((ev) => ev.type === 'hit')?.y, from.y);
    assert.equal(sampleEnemy(pig, s.time, { ...pig }).y, from.y);
    const next = pig.path;
    assert.equal(next.type, 'arc');
    let peak = 0;
    for (let part = 0; part <= 100; part += 1) {
      const pt = sampleEnemy(pig, next.at + (part * next.span) / 100, {
        ...pig,
      });
      peak = Math.max(peak, pt.y);
    }
    assert.ok(Math.abs(peak - 250) < 0.05);
    const end = sampleEnemy(pig, next.at + next.span, { ...pig });
    assert.ok(Math.abs(end.y) < 0.001);
    assert.ok(Math.abs(end.d - STRIKE) < 0.001);
  }
  assert.equal(s.tally.coins, 15);
});
