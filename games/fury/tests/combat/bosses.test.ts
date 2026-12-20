import assert from 'node:assert/strict';
import test from 'node:test';
import { PERCH, wound } from '../../src/sim/combat/blast';
import { kickable } from '../../src/sim/combat/kick';
import { entryTime } from '../../src/sim/chart/compose';
import { nextBeat, sampleEnemy } from '../../src/sim/combat/paths';
import { REALMS } from '../../src/sim/content/realms';
import { tapFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { Enemy, FuryState } from '../../src/sim/types/types';
import { stepOnce } from '../support/fury-bot';

import { bossBout as bout, bossLaunch as launch, ENCORES } from './late-cast';

function openingShots(s: FuryState) {
  const found = new Map<number, Enemy>();
  for (let tick = 0; tick < 240; tick += 1) {
    const events = stepOnce(s);
    for (const event of events) {
      if (event.type !== 'shot' || found.has(event.owner)) continue;
      const shot = s.enemies.find((e) => e.uid === event.uid);
      if (shot) found.set(event.owner, shot);
    }
  }
  return found;
}

void test('all 37 bosses load their own ammunition, including the previous world’s guest at a duet', () => {
  const seen = new Map<string, string | undefined>();
  for (let stop = 0; stop <= 36; stop += 1) {
    const { s } = bout(stop);
    const bosses = s.enemies.slice();
    const shots = openingShots(s);
    for (const boss of bosses) {
      const actor = shots.get(boss.uid)?.actor;
      if (seen.has(boss.actor))
        assert.equal(actor, seen.get(boss.actor), boss.actor);
      seen.set(boss.actor, actor);
    }
  }
  const cast = new Map<string, string>(REALMS.map((r) => [r.boss, r.shot]));
  cast.set('sun', 'sun');
  for (const [boss, ammo] of ENCORES) cast.set(boss, ammo);
  assert.equal(cast.size, 37);
  assert.deepEqual(seen, cast);
});

void test('a lane sweep five ticks into the first Sun kills it in view and jams its opening shot', () => {
  const { s, host } = bout(11, 1007);
  host.hp = 7;
  s.meter.armed = true;
  s.meter.meter = 1;
  for (let n = 0; n < 4; n += 1) stepOnce(s);
  tapFury(s, host.side);
  const fired = stepOnce(s);
  assert.equal(fired.filter((e) => e.type === 'super').length, 1);
  assert.equal(s.tally.bosses, 0);
  let children = 0;
  let misfires = 0;
  for (let i = 0; i < 170; i += 1) {
    for (const ev of stepOnce(s)) {
      if (ev.type === 'shot' && ev.owner === host.uid) children += 1;
      if (ev.type === 'kill' && ev.uid === host.uid) {
        assert.equal(ev.cause, 'super');
        assert.equal(Math.abs(ev.x), PERCH);
        assert.equal(ev.y, 0);
        if (ev.backfire === 'sun') misfires += 1;
      }
    }
  }
  assert.equal(children, 0);
  assert.equal(misfires, 1);
  assert.equal(s.tally.bosses, 1);
  assert.equal(s.enemies.length, 0);
  assert.equal(s.pony.hearts, s.pony.maxHearts);
});

void test('a first lunge and every enraged follow-up stay planted for at least 220 ms before the entire run-up', () => {
  const warnings = [];
  for (const stop of [0, 1, 2, 3, 11, 24, 35]) {
    const { s, host } = bout(stop);
    host.hp = 1;
    s.pony.invuln = 40;
    for (let i = 0; i < 1200; i += 1) {
      for (const event of stepOnce(s)) {
        if (event.type !== 'windup' || event.uid !== host.uid) continue;
        if (host.path.type !== 'lunge') throw new Error('Missing lunge');
        warnings.push(event.at - s.time - host.path.span);
      }
    }
  }
  assert.ok(warnings.length >= 14, warnings.length + ' warnings');
  assert.ok(
    Math.min(...warnings) >= 0.22 - STEP,
    'shortest warning ' + Math.min(...warnings),
  );
});

void test('dueling bosses keep their own side and give the same thumb time to answer each attack', () => {
  for (let stop = 8; stop <= 37; stop++) {
    if (stop % 12 === 11) continue;
    const { s, host } = bout(stop);
    const guest = s.enemies[1];
    if (!guest) throw new Error('No guest');
    s.pony.invuln = 40;
    const due = new Map<number, number[]>();
    for (let i = 0; i < 1800; i += 1) {
      const events = stepOnce(s);
      assert.equal(host.side, -guest.side, 'shared lane at ' + s.time);
      for (const ev of events) {
        if (ev.type !== 'windup' && ev.type !== 'shot') continue;
        const uid = ev.type === 'shot' ? ev.owner : ev.uid;
        if (uid !== host.uid && uid !== guest.uid) continue;
        const e = s.enemies.find((a) => a.uid === ev.uid);
        if (!e) throw new Error('Missing launch');
        const side = due.get(e.side) ?? [];
        side.push(e.at);
        due.set(e.side, side);
      }
    }
    for (const lane of due.values()) {
      lane.sort((a, b) => a - b);
      assert.ok(lane.length >= 3);
      for (const [i, at] of lane.entries()) {
        const prev = lane[i - 1];
        if (prev !== undefined)
          assert.ok(at - prev >= 0.2, at + ' follows ' + prev);
      }
    }
    assert.equal(due.size, 2);
  }
});

void test('the thresher spits a live egg from the rollers, bounces it off the lane and eats a perfect return', () => {
  const { s, host } = bout(0);
  const egg = launch(s, host);
  assert.equal(egg.side, host.side);
  assert.equal(egg.actor, 'panicEgg');
  assert.equal(egg.owner, host.uid);
  assert.ok(Math.abs(egg.d - 208) < 1e-9);
  assert.ok(Math.abs(egg.y - 68) < 1e-9);
  assert.ok(egg.at - egg.born >= 0.9);
  const bounces: number[] = [];
  while (s.time + STEP < egg.at) {
    stepOnce(s);
    if (egg.y < 1.5) bounces.push(s.step);
  }
  assert.ok(bounces.length >= 1);
  tapFury(s, host.side);
  const events = stepOnce(s);
  const answer = events.filter((e) => e.type === 'hit' && e.uid === host.uid);
  assert.equal(answer.length, 1);
  const hit = answer[0];
  if (hit?.type !== 'hit') throw new Error('No return');
  assert.equal(hit.returned, egg.uid);
  assert.equal(hit.grade, 'perfect');
  assert.equal(host.hp, host.maxHp - 1);
  assert.equal(s.enemies.includes(egg), false);
  assert.equal(s.tally.hits, 1);
});

void test('the grinning moon pilot loses no opening damage to a sweep, then tries to ram the pony', () => {
  const { s, host } = bout(4);
  s.meter.armed = true;
  s.meter.meter = 1;
  tapFury(s, host.side);
  stepOnce(s);
  const shot = launch(s, host);
  assert.equal(shot.actor, 'wedge');
  assert.equal(host.hp, host.maxHp - 5);
  assert.equal(host.intercepted, undefined);
  const events = [];
  for (let i = 0; i < 120; i += 1) events.push(...stepOnce(s));
  assert.equal(host.hp, host.maxHp - 5);
  assert.equal(
    events.filter((e) => e.type === 'windup' && e.uid === host.uid).length,
    1,
  );
});

void test('a boss shoved clear by a late kick cannot be kicked on the way out during its next warning', () => {
  const { s, host } = bout(7, 1035);
  host.v = 158 / 0.45;
  host.path = { type: 'lunge', span: 0.45, d: PERCH };
  host.at = s.time + 0.8;
  host.shove = { at: s.time, from: 76 };
  sampleEnemy(host, s.time, host);
  assert.equal(host.d, 76);
  assert.equal(kickable(s, host, host.side), false);
  s.time = host.at - 0.1;
  sampleEnemy(host, s.time, host);
  assert.equal(kickable(s, host, host.side), true);
});

void test('an uninterrupted queue of farmhands gives the opening egg a beat without losing a single farmhand', () => {
  const { s, host } = bout(0);
  const opening = nextBeat(s.grid, host.next + 0.91);
  for (let i = 0; i < 12; i += 1) {
    for (const side of [-1, 1] as const) {
      s.chart.push({
        at: opening + i * s.grid.beat,
        side,
        kind: 'grunt',
        actor: 'foreMan',
        v: 720,
        hp: 1,
        flips: 0,
        ammo: 0,
        cloak: false,
        wait: false,
        size: 1,
      });
    }
  }
  const shot = launch(s, host);
  assert.ok(shot.at - shot.born < 1.63, 'flight ' + (shot.at - shot.born));
  assert.equal(s.chart.length, 24);
  const times = s.chart.map(entryTime);
  assert.deepEqual(
    times,
    [...times].sort((a, b) => a - b),
  );
  assert.ok(times.every((t) => t >= s.time));
  for (const note of s.chart) {
    if (note.side === host.side) assert.ok(Math.abs(note.at - shot.at) >= 0.2);
  }
});

void test('the blue Suns keep one last crack for a hoof, a returned shot, a trick or a special', () => {
  for (const stop of [23, 35, 47]) {
    for (const cause of [
      'kick',
      'rampage',
      'return',
      'trick',
      'special',
    ] as const) {
      const { s, host } = bout(stop);
      launch(s, host);
      assert.equal(wound(s, host, host.hp - 1, 'blast', 'good'), false);
      assert.equal(host.hard, undefined);
      assert.equal(wound(s, host, 99, 'super', 'perfect'), false);
      assert.equal(host.hp, 1);
      assert.equal(host.hard, true);
      assert.equal(wound(s, host, 2, 'blast', 'good'), false);
      assert.equal(wound(s, host, 99, 'super', 'perfect'), false);
      assert.equal(s.tally.bosses, 0);
      assert.equal(wound(s, host, 1, cause, 'perfect'), true);
      assert.equal(s.tally.bosses, 1);
    }
  }
});

void test('a third Sun caught in an incoming sweep at 17 HP survives on one, charges, and takes the killing kick', () => {
  const { s, host } = bout(35, 1007);
  host.hp = 17;
  s.meter.armed = true;
  s.meter.meter = 1;
  for (let i = 0; i < 4; i += 1) stepOnce(s);
  tapFury(s, host.side);
  launch(s, host);
  assert.equal(host.hp, 1);
  assert.equal(host.hard, true);
  for (let i = 0; i < 420; i += 1) {
    if (kickable(s, host, host.side)) {
      tapFury(s, host.side);
    }
    const killed = stepOnce(s).find(
      (ev) => ev.type === 'kill' && ev.uid === host.uid,
    );
    if (killed?.type === 'kill') {
      assert.equal(killed.cause, 'kick');
      assert.equal(s.tally.bosses, 1);
      return;
    }
  }
  assert.fail('No playable last kick');
});

void test('the Baler plants both charges at its perch even after bouncing off an idle pony', () => {
  const { s, host } = bout(0, 1);
  s.pony.invuln = 40;
  let calls = 0;
  for (let n = 0; n < 500; n++) {
    const events = stepOnce(s);
    if (!events.some((e) => e.type === 'windup' && e.uid === host.uid))
      continue;
    calls += 1;
    assert.equal(host.d, PERCH);
    assert.equal(host.shove, null);
  }
  assert.equal(calls, 2);
});

void test('the Diva’s second shot reaches the same thumb after her first live shot', () => {
  const { s } = bout(10, 10);
  const guest = s.enemies[1];
  if (!guest) assert.fail('missing guest');
  assert.equal(guest.actor, 'diva');
  s.pony.invuln = 40;
  for (let n = 0; n < 800; n++) {
    stepOnce(s);
    const [first, second] = s.enemies.filter(
      (e) => e.kind === 'shot' && e.owner === guest.uid,
    );
    if (!first || !second) continue;
    assert.equal(second.side, first.side);
    assert.ok(second.at - first.at >= 0.205, second.at + ' after ' + first.at);
    return;
  }
  assert.fail('the pair never left the barrel');
});

void test('a burst opening shot leaves its beat free for the first Diva charge', () => {
  const { s } = bout(10, 10);
  const guest = s.enemies[1];
  if (!guest) assert.fail('missing guest');
  const shot = launch(s, guest);
  assert.equal(wound(s, shot, 1, 'blast', 'good'), true);
  for (let n = 0; n < 60; n++) {
    const events = stepOnce(s);
    for (const e of events) {
      if (e.type !== 'windup' || e.uid !== guest.uid) continue;
      assert.equal(e.at, shot.at);
      return;
    }
  }
  assert.fail('missing Diva warning');
});

void test('an opening charge stays behind the live round of either dueling boss', () => {
  for (const [seed, index] of [
    [1, 0],
    [9, 1],
  ] as const) {
    const { s } = bout(10, seed);
    const boss = s.enemies[index];
    if (!boss) assert.fail('missing duelist');
    const shot = launch(s, boss);
    for (let n = 0; n < 48; n++) stepOnce(s);
    assert.equal(boss.path.type, 'lunge');
    assert.equal(s.enemies.includes(shot), true);
    assert.equal(boss.side, shot.side);
    assert.ok(boss.at - shot.at >= 0.205, boss.actor);
  }
});

void test('the second Cuckoo windup follows a returned charge on the same tick across both clocks', () => {
  for (const clock of [3207, 415059]) {
    const { s } = bout(84, 11, clock);
    const guest = s.enemies.find((e) => e.actor === 'cuckoo');
    if (!guest) assert.fail('Missing Cuckoo');
    s.pony.invuln = s.time + 4;
    const tells: number[] = [];
    for (let tick = 1; tick <= 340; tick++) {
      if (tick === 308) tapFury(s, guest.side);
      const events = stepOnce(s);
      if (events.some((e) => e.type === 'windup' && e.uid === guest.uid))
        tells.push(tick);
    }
    assert.deepEqual(tells, [199, 338]);
  }
});
