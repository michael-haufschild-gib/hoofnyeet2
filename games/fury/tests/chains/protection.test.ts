import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import {
  GUARD_TICKS,
  afterglowTicks,
  bonusCoverTicks,
  SPECIAL_TICKS,
} from '../../src/sim/combat/special';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import { specialCost } from '../../src/sim/types/special';
import type { FuryState } from '../../src/sim/types/types';
import {
  commandArena,
  marchingSheep,
  playButtons,
  specialFires,
} from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { leadToFinal, waitForSlot } from '../lessons/player';
import { settledTap } from '../rhythm/fingering';

function start(s: FuryState, code: FootCode) {
  leadToFinal(s, code);
  const ev = settledTap(s);
  assert.equal(specialFires(ev)[0]?.footwork?.code, code);
  return s.step;
}

function collide(s: FuryState, side: -1 | 1) {
  marchingSheep(s, s.time - 0.26, side);
  return playButtons(s);
}

void test('a fresh normal SPECIAL during POWER spends once and the boot lands on its own target afterward', () => {
  const s = commandArena();
  const from = start(s, 'LLRR.LLR');
  assert.equal(specialReady(s), true);
  const now = marchingSheep(s, s.time, -1);
  const launch = settledTap(s);
  assert.deepEqual(specialFires(launch), [
    { type: 'special', stage: 'fire', id: 'quake' },
  ]);
  assert.equal(launch.find((e) => e.type === 'hit')?.uid, now.uid);
  for (let i = 0; i < 4; i++) assert.deepEqual(specialFires(settledTap(s)), []);
  assert.deepEqual(s.tally.lastSpecial, {
    atHit: specialCost(s.stop),
    uses: 1,
  });
  waitForSlot(s, from + 178);
  const later = marchingSheep(s, s.time + 0.65, -1);
  const slam = playButtons(s);
  assert.equal(slam.find((e) => e.type === 'hit')?.uid, later.uid);
  assert.equal(slam.find((e) => e.type === 'footwork')?.code, 'LLRR.LLR');
  assert.deepEqual(s.tally.lastSpecial, {
    atHit: specialCost(s.stop),
    uses: 1,
  });
  assert.equal(specialCharge(s), 0);
});

void test('a regular miss keeps its original refund time when an older command outlasts the sweep', () => {
  const s = commandArena();
  const from = start(s, 'LLRR.LLR');
  const release = settledTap(s);
  const due = s.step + SPECIAL_TICKS.quake + GUARD_TICKS;
  assert.equal(specialFires(release)[0]?.id, 'quake');
  waitForSlot(s, from + 180);
  assert.equal(s.meter.guard?.footwork?.code, 'LLRR.LLR');
  assert.equal(specialCharge(s), 0);
  waitForSlot(s, due - 1);
  assert.equal(specialCharge(s), 0);
  playButtons(s);
  assert.equal(specialCharge(s), specialCost(s.stop));
  assert.equal(specialReady(s), false);
  assert.equal(s.meter.refund, 'banked');
  assert.equal(s.tally.lastSpecial, undefined);
});

void test('a shorter unpaid follow-up cannot shorten the first earned bonus or stack its seconds twice', () => {
  const s = commandArena();
  const first = 'LRXRR.RX';
  const bonus = bonusCoverTicks(s, first);
  const main = start(s, first);
  const end = main + commandShow(first).ticks;
  waitForSlot(s, main + 70);
  const impact = collide(s, 1);
  assert.equal(impact.find((e) => e.type === 'footwork')?.code, first);
  waitForSlot(s, main + 54 + 70);
  const second = start(s, 'LLRR.LL');
  const tail = second + commandShow('LLRR.LL').ticks + GUARD_TICKS;
  const until = end + GUARD_TICKS + bonus;
  assert.ok(tail < until);
  waitForSlot(s, tail);
  assert.deepEqual(s.tally.recent, [first]);
  assert.equal(afterglowTicks(s), until - tail);
  waitForSlot(s, until - 2);
  const last = collide(s, -1);
  assert.equal(last.find((e) => e.type === 'bonk')?.guarded, undefined);
  assert.equal(s.tally.hurts, 0);
  assert.deepEqual(s.tally.recent, [first]);
  collide(s, 1);
  assert.equal(s.tally.hurts, 1);
  assert.equal(s.meter.guard, undefined);
});

void test('a second command catches live boss attacks while the earlier strikes and parries each keep a single receipt', () => {
  const { s, host } = bossBout(29);
  const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
  if (!guest) assert.fail('No duet');
  const leadHp = host.hp;
  const guestHp = guest.hp;
  waitForSlot(s, 166);
  const first = start(s, 'LLRR.LL');
  const second = start(s, 'LLRR.RR');
  assert.ok(second < first + 168);
  const end = second + 172 + GUARD_TICKS;
  const paid: FootCode[] = [];
  const parries: number[] = [];
  const others: number[] = [];
  while (s.step < end - 1) {
    for (const event of playButtons(s)) {
      if (event.type === 'footwork') paid.push(event.code);
      if (event.type !== 'bonk') continue;
      assert.equal(event.guarded, 'covered');
      assert.notEqual(event.uid, host.uid);
      if (event.uid === guest.uid) parries.push(guest.count);
      else others.push(event.uid);
    }
  }
  assert.deepEqual(paid, ['LLRR.RR']);
  assert.deepEqual(parries, [1, 2]);
  assert.equal(others.length, 2);
  assert.equal(new Set(others).size, others.length);
  assert.equal(host.hp, leadHp - 1);
  assert.equal(guest.hp, guestHp - 2);
  assert.equal(s.tally.hurts, 0);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(s.meter.guard?.untilTick, end);
});

void test('a repeated page cannot displace the live page or consume a full ordinary charge', () => {
  const s = commandArena();
  const first = start(s, 'LLRR.LL');
  leadToFinal(s, 'LLRR.LL');
  const refused = settledTap(s);
  assert.deepEqual(specialFires(refused), []);
  assert.equal(refused.find((e) => e.type === 'switchTricks')?.code, 'LLRR.LL');
  assert.equal(s.meter.special?.startTick, first);
  assert.equal(s.meter.resting?.length, 1);
  assert.equal(s.meter.backing, undefined);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(specialCharge(s), specialCost(s.stop));
});
