import { specialCost } from '../../src/sim/types/special';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  redeemSpecial,
  nextSpecial,
  specialCharge,
} from '../../src/sim/combat/charge';
import {
  GUARD_TICKS,
  SPECIAL_TICKS,
  specialReach,
} from '../../src/sim/combat/special';
import { STRIKE } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { chargedWave, marchingSheep, playButtons } from './entrants';

const DEBUTS = [
  [3, 'trojan', 144],
  [5, 'napalm', 162],
  [8, 'bovine', 156],
  [12, 'runaway', 120],
  [17, 'gavel', 150],
  [23, 'cluck', 132],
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
  const s = booked(0);
  const order = [];
  for (let i = 0; i < 400; i++) {
    if (i === 97) {
      s.stop = 19;
      s.tally.orbitalAt = 98;
      s.tally.drawnSpecial = 'gavel';
    }
    const move = nextSpecial(s);
    order.push(move);
    const forecast = nextSpecial(s, 1);
    assert.equal(redeemSpecial(s, s.tally.hits), true);
    assert.equal(nextSpecial(s), forecast);
    assert.notEqual(forecast, move);
    s.tally.hits += 20;
  }
  for (const [uses, id, duration] of DEBUTS) {
    assert.equal(order.indexOf(id), uses, id);
    assert.equal(SPECIAL_TICKS[id], duration, id);
  }
  assert.deepEqual(order.slice(97, 99), ['gavel', 'orbital']);
  assert.equal(new Set(order.slice(99)).size, 10);
  assert.notDeepEqual(order.slice(100, 110), order.slice(110, 120));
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
    assert.equal(specialCharge(s), specialCost(s.stop));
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
    [5, [30, 75, 117], [140, 222, 300]],
    [17, [35, 83, 121], [164, 270, 340]],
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

void test('automatic helpers, a partial bank and crossing into a new world leave a held special alone', () => {
  const s = booked(17);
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
