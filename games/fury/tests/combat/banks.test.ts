import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import { bossBout, bossLaunch } from './late-cast';
import { specialReady, specialCharge } from '../../src/sim/combat/charge';
import { startRampage } from '../../src/sim/combat/slay';
import { planted } from '../../src/sim/combat/carry';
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
    s.tally.hits = 20 * (uses + 1);
    if (uses) s.tally.lastSpecial = { uses, atHit: 20 * uses };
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

void test('the boss bell keeps all three banks on their original arcs with both lanes playable', () => {
  for (const actor of ['piggy', 'biggles', 'brunnhilde'] as const) {
    const { s, pig } = bank();
    s.wave = 1;
    s.stop = 1;
    pig.actor = actor;
    const first = play(s, 'L');
    assert.equal(first.find((e) => e.type === 'flip')?.uid, pig.uid);
    assert.equal(s.phase, 'wave');
    const out = pig.path;
    if (out.type !== 'arc') assert.fail('bank must leave');
    while (s.time + STEP < out.at + out.span) play(s);
    assert.equal(s.phase, 'wave');
    const back = play(s, 'R');
    assert.equal(back.find((e) => e.type === 'flip')?.uid, pig.uid);
    assert.equal(s.phase, 'lull');
    const arc = pig.path;
    if (arc.type !== 'arc') assert.fail('bank must cross');
    const enterAt = s.step + 48;
    while (s.step < enterAt - 1) play(s);
    const before = sampleEnemy(pig, enterAt * STEP, { ...pig });
    const bell = play(s);
    assert.equal(
      bell.some((e) => e.type === 'wave' && e.boss),
      true,
    );
    assert.equal(s.phase, 'boss');
    assert.equal(s.enemies.includes(pig), true);
    assert.equal(pig.path, arc);
    assert.deepEqual([pig.x, pig.y, pig.flips], [before.x, before.y, 3]);
    assert.ok(pig.y > 0);
    while (s.time + STEP < arc.at + arc.span) play(s);
    const catchIt = play(s, 'L');
    assert.equal(catchIt.find((e) => e.type === 'flip')?.uid, pig.uid);
    assert.equal(s.tally.coins, 9);
    assert.equal(pig.flips, 2);
  }
});

void test('a catch buffered just before the entrance pays once without firing an AUTO at the new boss', () => {
  const { s, pig } = bank(51 * STEP);
  pig.flips = 3;
  s.wave = 1;
  s.stop = 1;
  s.meter.armed = true;
  while (s.step < 47) play(s);
  s.pony.locks[-1] = 51 * STEP;
  play(s, 'L');
  assert.equal(s.pony.queued[-1]?.weapon, s.meter.weapon);
  play(s);
  assert.equal(s.phase, 'boss');
  assert.equal(s.pony.queued[-1]?.weapon, undefined);
  play(s);
  const catchIt = play(s);
  assert.equal(catchIt.find((e) => e.type === 'flip')?.uid, pig.uid);
  assert.equal(s.tally.coins, 3);
  assert.equal(s.meter.armed, true);
  assert.equal(s.meter.used, 0);
  assert.equal(s.pony.queued[-1], null);
});

void test('the winning blow cashes a live juggle once and leaves an untouched bank unpaid', () => {
  const { s, host } = bossBout(1);
  bossLaunch(s, host);
  const pig = marchingSheep(s, s.time, -1);
  pig.actor = 'piggy';
  pig.kind = 'pinata';
  pig.flips = 5;
  play(s, 'L');
  assert.equal(pig.flips, 4);
  const fresh = marchingSheep(s, s.time + 0.5, 1);
  fresh.actor = 'biggles';
  fresh.kind = 'pinata';
  fresh.flips = 5;
  assert.equal(wound(s, host, host.hp, 'kick', 'perfect'), true);
  const cash = play(s);
  assert.equal(s.phase, 'clear');
  assert.deepEqual(
    cash.flatMap((e) =>
      e.type === 'kill' && e.kind === 'pinata' ? [e.uid] : [],
    ),
    [pig.uid],
  );
  const paid = s.tally.coins;
  assert.deepEqual(
    cash.flatMap((e) => (e.type === 'coins' && e.x === pig.x ? [e.n] : [])),
    [10],
  );
  assert.equal(s.tally.hits, 1);
  assert.equal(s.enemies.includes(fresh), true);
  for (let i = 0; i < 140; i++) play(s, 'R');
  assert.equal(s.tally.coins, paid);
  assert.equal(s.tally.hits, 1);
});

// A pig's first crossing takes two beats or 90 ticks on Candy's 160 BPM grid.
function candyCrossing(
  offset: number,
  toss: number,
  elapsed: number,
  wait: number,
) {
  const s = createFury({ seed: 11, route: ['candy'], perks: ['long'] });
  s.phase = 'wave';
  s.levelStep = offset;
  s.since = offset * STEP;
  s.step = offset + toss - 1;
  s.time = s.step * STEP;
  s.grid.zero += s.since;
  s.grid.beat += wait / 2;
  const pig = marchingSheep(s, s.time + STEP, -1);
  pig.kind = 'pinata';
  pig.actor = 'piggy';
  pig.flips = 5;
  marchingSheep(s, s.time + 4, -1);
  if (elapsed === 72) startRampage(s, 9);
  play(s, 'L');
  assert.equal(pig.flips, 4);
  for (let i = 1; i < elapsed; i++) play(s);
  return { s, pig };
}

void test('a Rampage can catch the bank four fifths through its toss on both clocks without catching it early', () => {
  for (const offset of [0, 4429]) {
    for (const wait of [0, STEP / 1000]) {
      const { s, pig } = candyCrossing(offset, 1495, 72, wait);
      const catchIt = play(s, 'R');
      assert.equal(
        catchIt.find((e) => e.type === 'flip')?.uid,
        wait ? undefined : pig.uid,
      );
      assert.equal(pig.flips, wait ? 4 : 3);
    }
  }
});

void test('a returning pig pays a PERFECT exactly nine tenths into its toss and a GOOD just before', () => {
  for (const offset of [0, 4429]) {
    for (const wait of [0, STEP / 1000]) {
      const { s } = candyCrossing(offset, 1497, 81, wait);
      assert.equal(
        play(s, 'R').find((e) => e.type === 'kick')?.grade,
        wait ? 'good' : 'perfect',
      );
    }
  }
});

void test('the crew recognises a planted catch on the same tick as the PERFECT grade', () => {
  for (const offset of [0, 4429]) {
    for (const wait of [0, STEP / 1000]) {
      const { s, pig } = candyCrossing(offset, 1497, 81, wait);
      s.stop = 7;
      play(s);
      assert.equal(planted(s, pig), !wait);
    }
  }
});

void test('a pig lands back on its hoof line after ninety ticks and spends a real extra fraction in flight', () => {
  for (const offset of [0, 4429]) {
    for (const wait of [0, STEP / 1000]) {
      const { s, pig } = candyCrossing(offset, 1506, 90, wait);
      play(s);
      assert.equal(pig.path.type, wait ? 'arc' : 'march');
      assert.equal(pig.y === 0, !wait);
    }
  }
});
