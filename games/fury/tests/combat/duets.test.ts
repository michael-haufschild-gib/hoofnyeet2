import assert from 'node:assert/strict';
import test from 'node:test';
import { PERCH, wound } from '../../src/sim/combat/blast';
import { kickable } from '../../src/sim/combat/kick';
import { bossAmmo, bossAt, plusOneAt } from '../../src/sim/content/realms';
import { tapFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { Enemy, FuryState } from '../../src/sim/types/types';
import { stepOnce } from '../support/fury-bot';
import { bossBout, bossLaunch } from './late-cast';

function grounded(actor: Enemy) {
  assert.equal(actor.d, PERCH, actor.actor + ' at ' + actor.x);
  assert.equal(actor.y, 0, actor.actor);
}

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
