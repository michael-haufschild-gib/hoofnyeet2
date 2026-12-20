import assert from 'node:assert/strict';
import test from 'node:test';
import { entryTime } from '../../src/sim/chart/compose';
import { PERCH, wound } from '../../src/sim/combat/blast';
import { oppositionLeft, specialReady } from '../../src/sim/combat/charge';
import { kickable } from '../../src/sim/combat/kick';
import { bossAmmo, bossAt, plusOneAt } from '../../src/sim/content/realms';
import { tapFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { specialCost } from '../../src/sim/types/special';
import type {
  Enemy,
  FuryState,
  Side,
  SuperId,
} from '../../src/sim/types/types';
import { stepOnce } from '../support/fury-bot';
import { bossBout, bossLaunch } from './late-cast';

function grounded(actor: Enemy) {
  assert.equal(actor.d, PERCH, actor.actor + ' at ' + actor.x);
  assert.equal(actor.y, 0, actor.actor);
}

function pressAuto(s: FuryState, side: Side, weapon: SuperId = 'nuke') {
  s.meter.armed = true;
  s.meter.meter = 1;
  s.meter.weapon = weapon;
  tapFury(s, side);
  const events = stepOnce(s);
  assert.deepEqual(
    events.filter((e) => e.type === 'super'),
    [{ type: 'super', weapon, side }],
  );
}

void test('a Nuclear Option on two audited arrivals detonates the chosen ammunition and singes the other boss once', () => {
  for (const side of [-1, 1] as const) {
    const { s } = bossBout(55, 11, 0, ['auditor']);
    const struck = s.enemies.find((e) => e.side === side);
    const other = s.enemies.find((e) => e.side !== side);
    if (!struck || !other) assert.fail('missing second barrel');
    const start = other.hp;
    pressAuto(s, side);
    assert.equal(s.meter.sweep.side, 0);
    assert.equal(struck.intercepted?.damage, 30);
    assert.equal(other.intercepted?.damage, 2);
    const events = [];
    for (let t = 0; t < 180; t++) events.push(...stepOnce(s));
    const killed = events.filter((e) => e.type === 'kill' && e.backfire);
    assert.deepEqual(
      killed.map((e) => e.type === 'kill' && e.uid),
      [struck.uid],
    );
    assert.equal(
      events.some((e) => e.type === 'shot' && e.owner === other.uid),
      true,
    );
    assert.equal(other.hp, start - 2);
    assert.equal(other.intercepted, undefined);
  }
});

void test('a special pressed after lethal hits on both barrels stays banked even before the first backfire plays', () => {
  for (const stop of [19, 46, 55]) {
    const { s, host } = bossBout(stop, 11, 0, stop === 19 ? [] : ['auditor']);
    if (host.path.type !== 'arc') assert.fail('opening leap');
    const ready = host.path.at + host.path.span * 0.72;
    while (s.time < ready) stepOnce(s);
    s.tally.hits = specialCost(s.stop);
    pressAuto(s, host.side);
    assert.equal(s.phase, 'boss');
    assert.equal(s.enemies.filter((e) => e.kind === 'boss').length, 2);
    assert.equal(oppositionLeft(s), false);
    assert.equal(specialReady(s), false);
    tapFury(s, 'S');
    const events = stepOnce(s);
    assert.equal(
      events.some((e) => e.type === 'special'),
      false,
    );
    assert.equal(s.tally.lastSpecial, undefined);
    for (let i = 0; i < 145; i++) stepOnce(s);
    assert.equal(s.phase, 'clear');
    assert.equal(s.tally.hits, specialCost(s.stop));
  }
});

void test('a singed partner or a Sun that will survive its own blast keeps a real special available', () => {
  const duet = bossBout(55);
  duet.s.tally.hits = specialCost(duet.s.stop);
  pressAuto(duet.s, duet.host.side);
  assert.equal(specialReady(duet.s), true);
  const solo = bossBout(23);
  solo.s.tally.hits = specialCost(solo.s.stop);
  wound(solo.s, solo.host, solo.host.hp, 'super', 'perfect');
  assert.equal(specialReady(solo.s), true);
  const unprotected = bossBout(23);
  unprotected.s.tally.hits = specialCost(unprotected.s.stop);
  wound(
    unprotected.s,
    unprotected.host,
    unprotected.host.hp,
    'return',
    'perfect',
  );
  assert.equal(specialReady(unprotected.s), false);
});

void test('waiting for both audited loads earns two backfires with one kick and a solo entrance takes full damage', () => {
  const { s, host } = bossBout(55, 11, 0, ['auditor']);
  if (host.path.type !== 'arc') assert.fail('opening leap');
  const reveal = host.path.at + host.path.span * 0.7;
  while (s.time + STEP < reveal) stepOnce(s);
  pressAuto(s, host.side);
  assert.deepEqual(
    s.enemies
      .filter((e) => e.kind === 'boss')
      .map((e) => e.intercepted?.damage),
    [30, 30],
  );
  const kills = [];
  for (let t = 0; t < 180; t++) {
    for (const ev of stepOnce(s)) {
      if (ev.type === 'kill' && ev.backfire) kills.push(ev.backfire);
    }
  }
  assert.deepEqual(kills, ['friedSibling', 'codSoap']);
  const solo = bossBout(3);
  pressAuto(solo.s, solo.host.side === 1 ? -1 : 1);
  assert.equal(solo.host.intercepted?.damage, 4);
});

void test('an ignored charge recoils completely before the next planted warning, including furious guests and both later Suns', () => {
  let warnings = 0;
  for (const stop of [12, 13, 17, 23, 24, 30, 34, 35, 36, 47, 49]) {
    const { s, host } = bossBout(stop, 4);
    s.pony.invuln = 20;
    host.hp = Math.floor(host.hp / 2);
    for (let tick = 0; tick < 1100; tick++) {
      for (const ev of stepOnce(s)) {
        if (ev.type !== 'windup') continue;
        const actor = s.enemies.find((e) => e.uid === ev.uid);
        if (!actor || actor.path.type !== 'lunge')
          assert.fail('missing charge at ' + stop);
        grounded(actor);
        assert.ok(ev.at - s.time - actor.path.span >= 0.22 - 1e-7);
        assert.equal(actor.path.span, 0.45);
        warnings++;
      }
      for (const e of s.enemies) {
        if (e.path.type !== 'lunge' || e.at - s.time < e.path.span) continue;
        grounded(e);
        assert.equal(kickable(s, e, e.side), false, e.actor);
      }
    }
  }
  assert.ok(warnings > 80, 'only ' + warnings + ' warnings');
});

void test('either member of a duet can be intercepted first, leaving a single live opener and no shot from the dead one', () => {
  for (let stop = 12; stop <= 37; stop++) {
    if (stop % 12 === 11) continue;
    for (const slot of [0, 1]) {
      const { s } = bossBout(stop);
      const out = s.enemies[slot];
      const live = s.enemies[1 - slot];
      if (!out || !live) assert.fail('missing act');
      assert.equal(
        out.actor,
        slot === 0
          ? bossAt(s.route, stop).actor
          : plusOneAt(s.route, stop)?.actor,
      );
      wound(s, out, out.hp, 'special', 'perfect');
      const actions = [];
      for (let i = 0; i < 215; i++) actions.push(...stepOnce(s));
      const kill = actions.find((e) => e.type === 'kill' && e.uid === out.uid);
      if (kill?.type !== 'kill') assert.fail(out.actor);
      assert.equal(kill.backfire, bossAmmo(out.actor));
      assert.equal(
        actions.some((ev) => ev.type === 'shot' && ev.owner === out.uid),
        false,
      );
      assert.equal(
        actions.some((ev) => ev.type === 'shot' && ev.owner === live.uid),
        true,
      );
      assert.equal(s.phase, 'boss');
      assert.equal(s.tally.bosses, 1);
      assert.equal(wound(s, live, live.hp, 'trick', 'perfect'), true);
      stepOnce(s);
      assert.equal(s.tally.bosses, 2);
      assert.equal(s.phase, 'clear');
    }
  }
});

void test('a clean kick on the last live guest’s scrambled eye grants one return and ends the duet', () => {
  const { s, host } = bossBout(17);
  const other = s.enemies[1];
  if (!other) assert.fail('missing previous act');
  assert.equal(other.actor, 'blender');
  wound(s, host, host.hp, 'special', 'perfect');
  const shot = bossLaunch(s, other);
  assert.equal(shot.actor, 'yolkEye');
  assert.equal(wound(s, other, other.hp - 1, 'blast', 'good'), false);
  while (s.time + STEP < shot.at) stepOnce(s);
  tapFury(s, other.side);
  const returned = stepOnce(s);
  assert.equal(
    returned.filter(
      (e) => e.type === 'hit' && e.uid === other.uid && e.returned === shot.uid,
    ).length,
    1,
  );
  assert.equal(
    returned.filter(
      (e) => e.type === 'kill' && e.uid === other.uid && e.cause === 'return',
    ).length,
    1,
  );
  assert.equal(s.tally.bosses, 2);
  assert.equal(s.phase, 'clear');
});

function firstAttacks(s: FuryState) {
  const intro = s.step;
  const calls = [];
  for (let t = 0; t < 390; t++) {
    for (const ev of stepOnce(s)) {
      if (ev.type !== 'shot' && ev.type !== 'windup') continue;
      const move = s.enemies.find((e) => e.uid === ev.uid);
      if (!move) assert.fail('missing move');
      calls.push([
        s.step - intro,
        move.actor,
        ev.type,
        move.side,
        Math.round((move.at - s.time) * 1e6),
        Math.round(move.x * 1e6),
        Math.round(move.y * 1e6),
      ]);
    }
  }
  return calls;
}

void test('a long uninterrupted clock and a fresh checkpoint announce the same throws and charges on the same ticks', () => {
  for (let stop = 12; stop < 60; stop++) {
    const seed = 2024 + stop;
    const now = firstAttacks(bossBout(stop, seed).s);
    const later = firstAttacks(bossBout(stop, seed, 151557).s);
    assert.ok(now.length >= 2);
    assert.deepEqual(later, now, 'level ' + (stop + 1));
  }
});

void test('the first headliner gets to wind up and its first projectile reaches the pony before support arrives', () => {
  for (const stop of [1, 2, 3, 7, 8, 19, 25, 46, 55]) {
    const { s, host } = bossBout(stop);
    const entrance = Math.min(...s.chart.map(entryTime));
    const opening = bossLaunch(s, host);
    assert.ok(opening.at < entrance, host.actor + ' gets the opening shot');
    let windup = false;
    while (s.time < entrance) {
      const events = stepOnce(s);
      if (events.some((ev) => ev.type === 'windup' && ev.uid === host.uid)) {
        windup = true;
        break;
      }
    }
    assert.equal(windup, true, host.actor + ' winds up alone');
    assert.ok(entrance < s.since + 6, host.actor + ' has timely backup');
  }
});

void test('a woodchipper sunk into a fresh overtime headliner leaves the boss fighting and its partner untouched', () => {
  const { s, host } = bossBout(55);
  const guest = s.enemies[1];
  assert.equal(guest?.kind, 'boss');
  const hp = host.hp;
  s.meter.armed = true;
  s.meter.meter = 1;
  s.meter.weapon = 'chipper';
  tapFury(s, host.side);
  stepOnce(s);
  assert.equal(host.intercepted?.damage, 15);
  assert.equal(guest.intercepted, undefined);
  const landing = host.next;
  while (s.time < landing) stepOnce(s);
  assert.equal(host.hp, hp - 15);
  assert.equal(guest.hp, guest.maxHp);
});

void test('a lane sweep leaves armour for a return on late Suns both in the air and after the first shot', () => {
  for (const [stop, damage] of [
    [0, 3],
    [11, 8],
    [12, 4],
    [23, 14],
    [35, 20],
    [47, 26],
    [59, 32],
    [71, 38],
    [95, 50],
  ] as const) {
    const opener = bossBout(stop);
    pressAuto(opener.s, opener.host.side, 'chipper');
    assert.equal(opener.host.intercepted?.damage, damage, 'arrival ' + stop);
    const { s, host } = bossBout(stop);
    bossLaunch(s, host);
    pressAuto(s, host.side, 'vortex');
    assert.equal(host.hp, host.maxHp - damage, 'after launch ' + stop);
  }
});

void test('an audited Brenda survives a full-strength sweep and a nuclear hit still deals thirty-two', () => {
  const { s, host } = bossBout(59, 11, 0, ['auditor']);
  assert.equal(host.maxHp, 61);
  bossLaunch(s, host);
  pressAuto(s, host.side, 'laser');
  assert.equal(host.hp, 29);
  const bomb = bossBout(59, 11, 0, ['auditor']);
  pressAuto(bomb.s, bomb.host.side);
  assert.equal(bomb.host.intercepted?.damage, 32);
});

void test('the final knockout gives the judges their full sitting after a second and a quarter of recoil', () => {
  const { s, host } = bossBout(1);
  bossLaunch(s, host);
  wound(s, host, host.hp, 'kick', 'perfect');
  stepOnce(s);
  assert.equal(s.phase, 'clear');
  const start = s.step;
  for (let n = 0; n < 420 && s.phase === 'clear'; n++) stepOnce(s);
  assert.equal(s.step - start, 414);
  assert.equal(s.phase, 'pick');
});

void test('a third-tour boss keeps one plate against a chipper and a nuke can finish a damaged shell', () => {
  for (const stop of [22, 24]) {
    const { s, host } = bossBout(stop);
    bossLaunch(s, host);
    wound(s, host, host.hp - 1, 'return', 'perfect');
    pressAuto(s, host.side, 'chipper');
    assert.equal(s.enemies.includes(host), stop === 24);
    if (stop === 24) {
      assert.equal(host.hp, 1);
      pressAuto(s, host.side);
      assert.equal(s.enemies.includes(host), false);
    }
  }
  const { s, host } = bossBout(24);
  bossLaunch(s, host);
  pressAuto(s, host.side);
  assert.equal(s.enemies.includes(host), true);
  assert.equal(host.hp, 1);
  assert.equal(host.hard, undefined);
  assert.equal(wound(s, host, 1, 'kick', 'good'), true);
});
