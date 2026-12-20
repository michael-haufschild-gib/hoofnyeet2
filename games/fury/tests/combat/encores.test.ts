import assert from 'node:assert/strict';
import test from 'node:test';
import { PERCH, wound } from '../../src/sim/combat/blast';
import { entryTime } from '../../src/sim/chart/compose';
import { kickable } from '../../src/sim/combat/kick';
import { placeEnemy, sampleEnemy } from '../../src/sim/combat/paths';
import { BOSS_ACTS, bossAct } from '../../src/sim/content/bosses';
import {
  bossAmmo,
  bossAt,
  plusOneAt,
  standardRoute,
} from '../../src/sim/content/realms';
import { actorDef, SHEETS } from '../../src/sim/content/roster';
import { tapFury } from '../../src/sim/sim';
import { CONTACT, STEP, STRIKE } from '../../src/sim/tuning';
import type { Cause, Enemy } from '../../src/sim/types/types';
import { stepOnce } from '../support/fury-bot';
import { marchingSheep } from './entrants';
import { bossBout, bossLaunch, ENCORES } from './late-cast';

const TOUR = standardRoute();
const PAIRS = [15, 17, 18, 22, 24, 27, 31, 36];

void test('the two later companies and their guests use the same named weapons, including both new solar finales', () => {
  assert.equal(Object.keys(BOSS_ACTS).length, 37);
  const props = new Set<string>();
  for (const [
    i,
    [actor, ammo, name, slug, inset, height, h, face],
  ] of ENCORES.entries()) {
    const stop = 12 + i;
    assert.deepEqual(bossAt(TOUR, stop), { actor, name });
    assert.equal(bossAmmo(actor), ammo);
    const { muzzle } = bossAct(actor);
    assert.deepEqual([muzzle.inset, muzzle.height], [inset, height]);
    const art = actorDef(ammo);
    const sheet = 'acts/' + slug;
    assert.deepEqual(art.art, { sheet, cell: actor === 'blueSun' ? 4 : 5 });
    if (!('sheet' in art.art)) assert.fail('missing prop ' + ammo);
    assert.equal(SHEETS[art.art.sheet], 288);
    assert.deepEqual([art.h, art.face], [h, face]);
    const portrait = actorDef(actor);
    assert.equal(portrait.h, actor === 'blueSun' ? 420 : 300);
    if (!['organCart', 'popcorn', 'blender', 'toasterBoss'].includes(actor))
      assert.deepEqual(portrait.art, { sheet, cell: 0 });
    props.add(ammo);
    const guest = plusOneAt(TOUR, stop + 1);
    if (stop % 12 === 10) assert.equal(guest, null);
    else if (stop % 12 === 11)
      assert.deepEqual(guest, { actor: 'cuckoo', name: 'The Late Early Bird' });
    else
      assert.deepEqual(guest, {
        actor,
        name: 'The Late ' + name.replace(/^The /, ''),
      });
  }
  assert.equal(props.size, 24);
});

void test('only the final perch is solar on a reordered tour and overtime calls the right cast back to both sides', () => {
  const tour = ['office', 'moon', 'clock', 'feast', 'gut'] as const;
  assert.equal(bossAt(tour, 4).actor, 'sun');
  assert.equal(bossAt(tour, 5).actor, 'frostbite');
  assert.equal(bossAt(tour, 6).actor, 'blender');
  assert.equal(bossAt(tour, 7).actor, 'cuckoo');
  assert.equal(bossAt(tour, 9).actor, 'blueSun');
  assert.equal(plusOneAt(tour, 9), null);
  assert.equal(plusOneAt(tour, 11)?.actor, 'postmaster');
  assert.equal(bossAt(tour, 12).actor, 'cuckoo');
  assert.equal(bossAt(tour, 14).actor, 'brenda');
  assert.equal(bossAt(tour, 19).actor, 'blueSun');
  assert.equal(bossAt(tour, 24).actor, 'brenda');
  assert.equal(plusOneAt(['gut', 'gut', 'office'], 10), null);
  for (let stop = 36; stop < 120; stop++) {
    assert.deepEqual(bossAt(TOUR, stop), bossAt(TOUR, stop - 24));
    assert.deepEqual(plusOneAt(TOUR, stop), plusOneAt(TOUR, stop - 24));
  }
});

function at(shot: Enemy, progress: number) {
  return sampleEnemy(shot, shot.born + (shot.at - shot.born) * progress, {
    x: 0,
    y: 0,
    d: 0,
    side: 1,
  });
}

function flight(shot: Enemy, boss: Enemy) {
  const muzzle = bossAct(boss.actor).muzzle;
  assert.equal(shot.path.type, 'lob');
  assert.equal(shot.size, 1);
  assert.equal(shot.actor, bossAmmo(boss.actor));
  assert.equal(shot.side, boss.side);
  assert.equal(shot.owner, boss.uid);
  assert.ok(shot.at - shot.born >= 0.9 - 1e-8);
  assert.ok(Math.abs(shot.d + muzzle.inset - PERCH) < 1e-7);
  assert.ok(Math.abs(shot.y - muzzle.height) < 1e-7);
  const sample = [];
  for (let i = 0; i <= 60; i++) {
    const pose = at(shot, i / 60);
    assert.ok(pose.d >= STRIKE - 1e-8 && pose.d <= PERCH, shot.actor);
    assert.ok(pose.y >= -1e-8 && pose.y < 270, shot.actor + ' at ' + pose.y);
    assert.equal(pose.side, boss.side);
    sample.push(Math.round(pose.d), Math.round(pose.y));
  }
  assert.deepEqual(sample.slice(-2), [STRIKE, 36]);
  assert.ok(sampleEnemy(shot, shot.at + 0.1, at(shot, 0)).d > CONTACT);
  return sample.join(',');
}

void test('all twenty-four new opening volleys trace distinct paths from the actual hand and charge after one or two counterable shots', () => {
  const flights = new Set<string>();
  for (const [i, [actor]] of ENCORES.entries()) {
    const { s, host } = bossBout(i + 12);
    assert.equal(host.actor, actor);
    const count = PAIRS.includes(i + 13) ? 2 : 1;
    assert.equal(host.ammo, count);
    let last = 0;
    const rounds = new Set<string>();
    let charge = 0;
    for (let tick = 0; tick < 330 && !charge; tick++) {
      for (const e of stepOnce(s)) {
        if (e.type === 'shot' && e.owner === host.uid) {
          const live = s.enemies.find((n) => n.uid === e.uid);
          if (!live) assert.fail('missing shot');
          assert.ok(live.at - last >= 0.205, actor);
          last = live.at;
          rounds.add(flight(live, host));
        }
        if (e.type === 'windup' && e.uid === host.uid) {
          if (host.path.type !== 'lunge') assert.fail(actor);
          assert.equal(host.path.span, 0.45);
          assert.ok(e.at - s.time - host.path.span >= 0.22 - 1e-8, actor);
          assert.ok(Math.abs(e.at - last) >= 0.205, actor);
          assert.equal(kickable(s, host, host.side), false);
          charge = s.time - host.born;
        }
      }
    }
    assert.equal(rounds.size, count, actor);
    assert.ok(charge > 0 && charge <= 2.5, actor + ' waited ' + charge);
    flights.add([...rounds].join('/'));
  }
  assert.equal(flights.size, 24);
});

void test('the heart rolls on the floor, the frozen teeth bounce three times and the toaster fires straight up before spitting sideways', () => {
  const shoot = (level: number) => {
    const { s, host } = bossBout(level - 1);
    return bossLaunch(s, host);
  };
  const heart = shoot(13);
  assert.equal(heart.actor, 'beatingHeart');
  assert.deepEqual(
    [0.3, 0.5, 0.69].map((t) => at(heart, t).y),
    [0, 0, 0],
  );
  assert.ok(at(heart, 0.85).y > 36);
  const teeth = shoot(16);
  assert.equal(teeth.actor, 'toeTeeth');
  const bounds = [0, 0.32, 0.63, 0.85];
  for (const [i, t] of bounds.entries()) {
    if (i > 0) assert.ok(at(teeth, t).y < 1e-6, 'bounce ' + i);
    assert.ok(at(teeth, (t + (bounds[i + 1] ?? 1)) / 2).y > 18);
  }
  const soul = shoot(18);
  assert.equal(soul.actor, 'burntSoul');
  assert.ok(at(soul, 0.25).d > soul.d - 10);
  assert.ok(at(soul, 0.25).y > soul.y + 25);
  const wheel = shoot(35);
  assert.equal(wheel.actor, 'marbleEgg');
  assert.ok(at(wheel, 0.6).d < at(wheel, 0.3).d);
  assert.equal(at(wheel, 0.6).y, 0);
});

void test('a perfect kick hits the owner of every later opening weapon exactly once without inventing a second return', () => {
  for (const [i, [actor, ammo]] of ENCORES.entries()) {
    const { s, host } = bossBout(i + 12);
    const shot = bossLaunch(s, host);
    assert.equal(shot.actor, ammo);
    while (s.time + STEP < shot.at) stepOnce(s);
    tapFury(s, host.side);
    const events = stepOnce(s);
    const returned = events.filter(
      (e) => e.type === 'hit' && e.returned === shot.uid,
    );
    assert.equal(returned.length, 1, actor);
    assert.equal(host.hp, host.maxHp - 1, actor);
    assert.equal(s.enemies.includes(shot), false, actor);
    assert.equal(s.tally.hits, 1, actor);
  }
});

void test('a lethal special on the entrance bursts the loaded round on its perch and cancels any second throw', () => {
  for (const [i, [actor, ammo]] of ENCORES.entries()) {
    const { s, host } = bossBout(i + 12);
    assert.equal(wound(s, host, 100, 'special', 'perfect'), false);
    const events = [];
    for (let tick = 0; tick < 230; tick++) events.push(...stepOnce(s));
    const burns = events.filter((e) => e.type === 'kill' && e.uid === host.uid);
    assert.equal(burns.length, 1, actor);
    const hit = burns[0];
    if (hit?.type !== 'kill') assert.fail(actor);
    assert.equal(hit.cause, 'special');
    assert.equal(hit.backfire, ammo);
    assert.deepEqual([Math.abs(hit.x), hit.y], [PERCH, 0]);
    assert.equal(
      events.some((e) => e.type === 'shot' && e.owner === host.uid),
      false,
    );
  }
});

void test('an entrance hit cracking the last shell costs the Sun its second throw, without cancelling a smaller intercepted hit', () => {
  for (const stop of [23, 35, 47, 59]) {
    for (const shatter of [true, false]) {
      const { s, host } = bossBout(stop);
      const hp = host.maxHp;
      wound(s, host, shatter ? hp + 1 : 2, 'super', 'perfect');
      assert.equal(host.ammo, 2);
      assert.equal(host.hp, hp);
      const first = bossLaunch(s, host);
      assert.equal(host.ammo, shatter ? 0 : 1);
      assert.equal(host.hp, shatter ? 1 : hp - 2);
      assert.equal(host.hard, shatter ? true : undefined);
      const followup = [];
      for (let n = 0; n < 65; n++) followup.push(...stepOnce(s));
      assert.equal(
        followup.filter((ev) => ev.type === 'shot' && ev.owner === first.owner)
          .length,
        shatter ? 0 : 1,
      );
      if (shatter)
        assert.equal(
          followup.some((ev) => ev.type === 'windup' && ev.uid === first.owner),
          true,
        );
    }
  }
});

void test('a burst round from the returning cuckoo still reserves its beat through the charge', () => {
  const { s } = bossBout(24, 4);
  const guest = s.enemies[1];
  if (!guest) assert.fail('missing guest');
  assert.equal(guest.actor, 'cuckoo');
  s.pony.invuln = 30;
  const calls = [];
  for (let n = 0; n < 1200; n++) {
    for (const ev of stepOnce(s)) {
      if (ev.type === 'shot' && ev.owner === guest.uid) {
        const shot = s.enemies.find((e) => e.uid === ev.uid);
        if (!shot) assert.fail('missing shot');
        calls.push(shot.at);
      }
      if (ev.type === 'windup' && ev.uid === guest.uid) calls.push(ev.at);
    }
  }
  assert.ok(calls.length > 6);
  for (const [i, t] of calls.entries())
    assert.ok(t - (calls[i - 1] ?? 0) >= 0.205, 'reused beat ' + t);
});

void test('a late grunt yields Brenda’s first on-beat counter during mercy and takes priority when it expires', () => {
  const { s, host } = bossBout(35);
  const egg = bossLaunch(s, host);
  // The opening volley no longer comes with a mob. Pay for the mercy
  // window with a real hit from the opposite lane.
  marchingSheep(s, egg.at - 0.53, host.side === 1 ? -1 : 1);
  while (s.time + STEP < egg.at) stepOnce(s);
  assert.equal(s.step, 300);
  assert.equal(s.time < s.pony.invuln, true);
  // Recreate the half-beat collision from the old chart, before solo entrances had a clear runway.
  const threat = marchingSheep(s, egg.at - s.grid.beat / 2, host.side);
  threat.actor = 'lieIn';
  threat.v = 720;
  threat.cloak = true;
  placeEnemy(threat, s.time);
  assert.ok(Math.abs(threat.d - 78.13558) < 1e-5);
  assert.equal(s.enemies.includes(threat), true);

  const exposed = structuredClone(s);
  exposed.pony.invuln = (s.step + 1) * STEP;
  tapFury(exposed, host.side);
  const ordinary = stepOnce(exposed).find((ev) => ev.type === 'hit');
  assert.equal(ordinary?.uid, threat.uid);
  assert.ok(ordinary && Math.abs(ordinary.x + 77.38558) < 1e-5);

  tapFury(s, host.side);
  const hits = stepOnce(s).filter((ev) => ev.type === 'hit');
  assert.deepEqual(
    hits.map((ev) => [ev.uid, ev.returned, ev.grade]),
    [
      [egg.uid, undefined, 'perfect'],
      [host.uid, egg.uid, 'perfect'],
    ],
  );
  const counter = hits[0];
  assert.ok(counter && Math.abs(counter.x + 91.74248) < 1e-5);
  assert.equal(host.hp, host.maxHp - 1);
  assert.equal(s.tally.hits, 1);
});

void test('a solo opening keeps helpers outside the stage until the first shot is ready', () => {
  for (const stop of [1, 4, 7, 11, 23, 35, 47]) {
    const { s, host } = bossBout(stop, 2109);
    assert.equal(s.enemies.length, 1);
    const first = Math.min(...s.chart.map(entryTime));
    assert.ok(
      first >= host.next - 1e-8,
      host.actor +
        ' entered with a helper ' +
        (host.next - first) +
        ' seconds early',
    );
    assert.ok(
      first - host.next < 7 * s.grid.beat,
      'no escort for ' + host.actor,
    );
    const launchAt = host.next;
    while (s.time + STEP < launchAt) {
      stepOnce(s);
      assert.equal(s.enemies.length, 1);
    }
    assert.equal(host.d, PERCH);
    assert.equal(host.count, 0);
  }
});

void test('levels four through twelve double kicks and returns only once the boss starts repeating its whole act', () => {
  function loss(stop: number, extraAct: number, cause: Cause, damage = 1) {
    const { s, host } = bossBout(stop);
    s.pony.invuln = 80;
    const target = 1 + bossAct(host.actor).moves.length + extraAct;
    for (let i = 0; i < 7200 && host.count < target; i++) stepOnce(s);
    assert.equal(host.count, target);
    const before = host.hp;
    wound(s, host, damage, cause, 'perfect');
    return before - host.hp;
  }
  assert.equal(loss(3, 0, 'kick'), 1);
  assert.equal(loss(2, 1, 'kick'), 1);
  assert.equal(loss(3, 1, 'kick'), 2);
  assert.equal(loss(4, 1, 'rampage', 2), 4);
  assert.equal(loss(11, 1, 'return'), 2);
  assert.equal(loss(12, 1, 'kick'), 1);
  for (const cause of [
    'super',
    'perk',
    'special',
    'blast',
    'gadget',
    'drive',
    'trick',
  ] as const)
    assert.equal(loss(3, 1, cause), 1, cause);
});
