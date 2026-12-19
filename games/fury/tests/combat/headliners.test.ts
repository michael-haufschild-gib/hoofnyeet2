import assert from 'node:assert/strict';
import test from 'node:test';
import { nextSpecial, specialCharge } from '../../src/sim/combat/charge';
import {
  GUARD_TICKS,
  SPECIAL_TICKS,
  specialReach,
} from '../../src/sim/combat/special';
import { STRIKE } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { chargedWave, marchingSheep, playButtons } from './entrants';

const DEBUTS = [
  [5, 'trojan', 144],
  [11, 'napalm', 162],
  [26, 'bovine', 156],
  [44, 'runaway', 120],
  [65, 'gavel', 150],
  [89, 'cluck', 132],
  [98, 'orbital', 192],
] as const;

function booked(uses: number) {
  const s = chargedWave(uses, uses >= 97 ? 98 : undefined);
  marchingSheep(s, 9, -1);
  return s;
}

function at(s: FuryState, d: number) {
  const e = marchingSheep(s, (d - STRIKE) / 200, 1);
  e.v = 0;
  e.path = { type: 'hold', d };
  return e;
}

void test('a player entering level 20 with a banked Gavelanche adds seven specials without losing the first three', () => {
  const order = Array.from({ length: 109 }, (_, i) => nextSpecial(booked(i)));
  assert.deepEqual(order.slice(0, 5), [
    'quake',
    'dung',
    'copter',
    'quake',
    'copter',
  ]);
  for (const [uses, id, duration] of DEBUTS) {
    assert.equal(order.indexOf(id), uses, id);
    assert.equal(SPECIAL_TICKS[id], duration, id);
  }
  const full = order.slice(89, 99);
  assert.equal(new Set(full).size, 10);
  assert.deepEqual(order.slice(99), full);
  assert.equal(nextSpecial(booked(97), 1), 'orbital');
  assert.equal(nextSpecial(booked(97), 2), 'cluck');
});

void test('each debut is refunded in an empty lane and one real swarm spends exactly one receipt across both sides', () => {
  for (const [uses, id, duration] of DEBUTS) {
    const s = booked(uses);
    playButtons(s, 'S');
    assert.equal(s.meter.special?.id, id);
    for (let i = 0; i < duration; i++) playButtons(s);
    assert.equal(nextSpecial(s), id);
    assert.equal(specialCharge(s), 0);
    for (let i = 0; i < GUARD_TICKS; i++) playButtons(s);
    assert.equal(specialCharge(s), 5);
    const right = at(s, 217);
    const left = at(s, 85);
    left.side = -1;
    const events = playButtons(s, 'S');
    for (let i = 0; i < duration; i++) events.push(...playButtons(s));
    const hit = events.filter(
      (e) => e.type === 'hit' && e.source === 'special',
    );
    assert.equal(hit.length, 2, id);
    assert.equal(
      s.enemies.includes(left) || s.enemies.includes(right),
      false,
      id,
    );
    assert.deepEqual(s.tally.lastSpecial, {
      atHit: s.tally.hits,
      uses: uses + 1,
    });
    assert.equal(specialCharge(s), 0);
    assert.equal(s.meter.guard?.untilTick, s.step + 120);
  }
});

void test('chilli bombs and judges punch through stationary tanks only on their three visible impacts', () => {
  const volleys = [
    [11, [30, 75, 117], [140, 222, 300]],
    [65, [35, 83, 121], [164, 270, 340]],
  ] as const;
  for (const [uses, ticks, radii] of volleys) {
    const s = booked(uses);
    const shots = radii.map((d) => at(s, d));
    const outside = at(s, radii[2] + 1);
    // A grunt can bowl over the next target between impacts.
    for (const target of [...shots, outside]) {
      target.kind = 'tank';
      target.hp = 2;
      target.maxHp = 2;
    }
    playButtons(s, 'S');
    for (const [i, victim] of shots.entries()) {
      const tick = ticks[i] ?? 0;
      assert.equal(victim.d, radii[i]);
      while (s.step < tick) playButtons(s);
      assert.ok(s.enemies.includes(victim));
      playButtons(s);
      assert.equal(s.enemies.includes(victim), false);
      assert.ok(s.enemies.includes(outside));
    }
  }
});

void test('automatic helpers, a half-empty bank and crossing into a new world leave a held special alone', () => {
  const s = booked(65);
  s.tally.hits -= 2;
  assert.equal(nextSpecial(s), 'gavel');
  s.stop = 16;
  s.tally.kills += 57;
  s.tally.hits += 1;
  assert.equal(specialCharge(s), 4);
  assert.equal(nextSpecial(s), 'gavel');
  assert.equal(specialReach('runaway', 0.35), 172.75);
  assert.equal(specialReach('bovine', 0.47), 310);
  assert.equal(specialReach('cluck', 1), 121);
});
