import assert from 'node:assert/strict';
import test from 'node:test';
import { kickable } from '../../src/sim/combat/kick';
import { tapFury } from '../../src/sim/sim';
import type { Enemy, FuryEvent, FuryState } from '../../src/sim/types/types';
import { specialCost } from '../../src/sim/types/special';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';

function next(s: FuryState, ready: () => boolean, limit = 480) {
  const events: FuryEvent[] = [];
  for (let i = 0; i < limit && !ready(); i++) events.push(...stepOnce(s));
  assert.ok(ready(), 'missed the opening by tick ' + s.step);
  return events;
}

function meet(s: FuryState, host: Enemy) {
  const events = next(s, () => kickable(s, host, host.side));
  assert.equal(host.path.type, 'lunge');
  assert.equal(
    events.some((ev) => ev.type === 'shot' && ev.owner === host.uid),
    false,
  );
  tapFury(s, host.side);
  const reply = stepOnce(s);
  assert.ok(reply.some((ev) => ev.type === 'hit' && ev.uid === host.uid));
  return reply;
}

void test('King Bidet starts in boxing range, changes his second hand on contact and offers a free chin', () => {
  const { s, host } = bossBout(6);
  const { bout } = host;
  if (bout?.kind !== 'box') throw new Error('Missing lobster');
  assert.equal(host.actor, 'lobster');
  assert.equal(host.ammo, 0);
  assert.equal(bout.move, 'jab');
  const hp = host.hp;
  meet(s, host);
  assert.equal(bout.counters, 1);
  assert.equal(bout.hit, s.time);
  assert.ok(host.shove && host.shove.from > 90);
  next(s, () => host.count === 2);
  assert.equal(bout.move, 'cross');
  meet(s, host);
  assert.equal(bout.move, 'chin');
  assert.ok(bout.free && bout.free > s.time);
  assert.equal(host.hp, hp - 2);
  meet(s, host);
  assert.equal(bout.free, undefined);
  assert.ok(host.hp < hp - 2);
  assert.equal(s.tally.hurts, 0);
  assert.equal(s.tally.bosses, 0);
});

void test('a missed punch hurts once, the second jab is avoidable and a declined opening never bites', () => {
  const { s, host } = bossBout(6);
  const { bout } = host;
  if (bout?.kind !== 'box') throw new Error('Missing prizefighter');
  const left = s.pony.hearts;
  const events = next(s, () => s.tally.hurts > 0);
  const harm = events.filter((ev) => ev.type === 'hurt');
  assert.equal(harm.length, 1);
  assert.equal(harm[0]?.uid, host.uid);
  assert.equal(s.pony.hearts, left - 1);
  assert.equal(bout.counters, 0);
  meet(s, host);
  assert.deepEqual([bout.move, bout.counters], ['jab', 1]);
  const expired: FuryEvent[] = [];
  let exposed = false;
  for (let i = 0; i < 500; i++) {
    for (const side of [-1, 1] as const) {
      if (s.pony.locks[side] > s.time || (exposed && side === host.side))
        continue;
      if (s.enemies.some((e) => kickable(s, e, side))) tapFury(s, side);
    }
    expired.push(...stepOnce(s));
    if (exposed && bout.free === undefined) break;
    if (bout.move === 'chin') exposed = true;
  }
  assert.equal(exposed, true);
  assert.equal(bout.free, undefined);
  assert.equal(
    expired.some((ev) => ev.type === 'hurt' && ev.uid === host.uid),
    false,
  );
  assert.equal(s.tally.hurts, 1);
  assert.equal(host.path.type, 'hold');
});

void test('the turkey needs three contacts to lose a wheel, a single tap cannot send it back', () => {
  const { s, host } = bossBout(7);
  const { bout } = host;
  if (bout?.kind !== 'wheel') throw new Error('Missing rind');
  const events: FuryEvent[] = [];
  for (const [i, move] of ['slow', 'stall', 'reverse'].entries()) {
    next(s, () => s.pony.locks[host.side] <= s.time);
    events.push(...meet(s, host));
    assert.equal(bout.taps, i + 1);
    assert.equal(bout.move, move);
  }
  assert.equal(
    events.some((ev) => ev.type === 'hit' && ev.returned !== undefined),
    false,
  );
  assert.equal(host.shove?.span, 0.36);
  const start = host.d;
  next(s, () => host.shove === null);
  assert.ok(host.d > start && host.d === 250);
});

void test('one kick on the wheel buys recovery but the failed push still costs at most one hurt', () => {
  const { s, host } = bossBout(7);
  meet(s, host);
  const hit = s.time;
  const miss = next(s, () => host.bout?.move === 'reset');
  assert.ok(s.time - hit >= 0.25);
  assert.equal(
    miss.filter((ev) => ev.type === 'hurt' && ev.uid === host.uid).length,
    1,
  );
  assert.equal(host.path.type, 'hold');
  next(s, () => host.count === 2);
  assert.equal(host.bout?.move, 'roll');
  assert.equal(s.tally.hurts, 1);
});

void test('a heel on the last jab tick changes the next hand, one tick late leaves one bruise and a fresh reply', () => {
  for (const late of [0, 1]) {
    const { s, host } = bossBout(6, 11);
    const start = s.step;
    const events = next(s, () => s.step === start + 351 + late);
    events.push(...playButtons(s, 'R'));
    assert.equal(host.hp, 11 + late);
    assert.equal(s.tally.hurts, late);
    assert.deepEqual(
      events
        .filter((ev) => ev.type === 'hurt' || ev.type === 'hit')
        .map((ev) => ev.uid),
      [host.uid],
    );
    next(s, () => host.count === 2);
    assert.equal(host.bout?.move, late ? 'jab' : 'cross');
    meet(s, host);
    assert.equal(s.tally.hurts, late);
  }
});

void test('a live POWER interrupts the return boxer low and a normal tap reaches the second while the uppercut winds up', () => {
  const { s, host } = bossBout(37, 11);
  const guest = s.enemies[1];
  if (!guest) assert.fail('missing organ cart');
  s.tally.hits = specialCost(s.stop);
  const start = s.step;
  const line = [
    [155, 'L'],
    [170, 'L'],
    [185, 'P'],
    [200, 'S'],
  ] as const;
  for (const [at, key] of line) {
    next(s, () => s.step === start + at - 1);
    playButtons(s, key);
  }
  assert.equal(s.meter.special?.footwork?.code, 'LLRR.LL');
  assert.equal(host.bout?.move, 'low');
  next(s, () => host.hp < host.maxHp);
  assert.equal(s.step - start, 246);
  assert.ok(s.meter.special?.caught.includes(host.uid));
  next(s, () => s.step === start + 278);
  const hit = playButtons(s, 'R');
  assert.ok(hit.some((ev) => ev.type === 'hit' && ev.uid === guest.uid));
  assert.equal(host.bout?.move, 'upper');
  assert.equal(s.meter.special?.footwork?.code, 'LLRR.LL');
  assert.equal(s.tally.hurts, 0);
});
