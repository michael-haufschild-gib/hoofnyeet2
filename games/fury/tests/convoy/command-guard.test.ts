import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import { redeemSpecial, specialCharge } from '../../src/sim/combat/charge';
import type { FuryState } from '../../src/sim/types/types';
import { marchingSheep, playButtons } from '../combat/entrants';
import {
  armedLead,
  barrelBout,
  bossBout,
  bossLaunch,
} from '../combat/late-cast';

function waitUntil(s: FuryState, tick: number) {
  while (s.step < tick) {
    assert.equal(s.phase, 'boss');
    playButtons(s);
  }
}

// Stage both barrels to hold the exact timers for the double catch.
function stagedRight(first: number) {
  const { s, host } = barrelBout(29);
  const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
  if (!guest) assert.fail('Missing duet');
  const egg = bossLaunch(s, host);
  const hp = [host.hp, guest.hp];
  // Place the final S four ticks before contact so the same two shells are in flight.
  let tick = first + 4;
  for (const key of ['R', 'R', 'P', 'sDown'] as const) {
    waitUntil(s, tick - 1);
    playButtons(s, key);
    tick += 20;
  }
  waitUntil(s, first + 67);
  const release = playButtons(s, 'sUp');
  assert.equal(
    release.find((e) => e.type === 'special' && e.stage === 'fire')?.footwork
      ?.code,
    'LLRR.RR',
  );
  return { s, host, guest, egg, hp };
}

void test('a command catches both staged boss rounds once with one receipt and no extra charge', () => {
  const { s, host, guest, egg, hp } = stagedRight(272);
  const next = s.enemies.find(
    (e) => e.kind === 'shot' && e.owner === guest.uid,
  );
  if (!next) assert.fail('Missing guest shot');
  const all = [];
  while (s.step < 400) all.push(...playButtons(s));
  assert.deepEqual(
    all.filter((e) => e.type === 'bonk').map((e) => [e.uid, e.guarded]),
    [
      [egg.uid, 'saved'],
      [next.uid, 'covered'],
    ],
  );
  assert.deepEqual(
    all.filter((e) => e.type === 'kill').map((e) => [e.uid, e.cause, e.grade]),
    [
      [egg.uid, 'special', 'perfect'],
      [next.uid, 'special', 'perfect'],
    ],
  );
  assert.deepEqual(
    all.filter((e) => e.type === 'hit').map((e) => [e.uid, e.returned]),
    [
      [host.uid, egg.uid],
      [guest.uid, next.uid],
    ],
  );
  assert.deepEqual([host.hp + 1, guest.hp + 1], hp);
  assert.deepEqual(
    all.filter((e) => e.type === 'footwork').map((e) => [e.code, e.points]),
    [['LLRR.RR', 30000]],
  );
  assert.equal(s.tally.hits, 0);
  assert.equal(specialCharge(s), 0);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(s.tally.hurts, 0);
});

void test('a round caught by the act cannot also count as a parry and the following lunge loses exactly one point', () => {
  const { s, host, egg, hp } = stagedRight(252);
  waitUntil(s, 357);
  const strike = playButtons(s);
  assert.equal(strike.find((e) => e.type === 'hit')?.uid, egg.uid);
  assert.equal(strike.find((e) => e.type === 'kill')?.uid, egg.uid);
  assert.equal(host.hp, hp[0]);
  waitUntil(s, 373);
  assert.equal(host.path.type, 'lunge');
  const contact = playButtons(s);
  assert.deepEqual(
    contact.filter((e) => e.type === 'bonk'),
    [{ type: 'bonk', uid: host.uid, side: host.side, guarded: 'covered' }],
  );
  assert.equal(
    contact.some((e) => e.type === 'footwork' || e.type === 'hit'),
    false,
  );
  assert.equal(host.hp + 1, hp[0]);
  assert.equal(host.path.type, 'hold');
  waitUntil(s, 389);
  assert.equal(host.hp + 1, hp[0]);
  assert.equal(s.tally.hurts, 0);
});

function guard(s: FuryState) {
  s.meter.guard = {
    atHit: s.tally.hits,
    footwork: { code: 'LLRR.RR', side: 1 },
    untilTick: s.step + 120,
  };
}

void test('a normal guard, generic thrower, missing owner, mercy or earlier round never borrows the command counter', () => {
  for (const mode of ['ordinary', 'thrower', 'missing', 'mercy', 'early']) {
    const { s, host } = bossBout(mode === 'early' ? 23 : 27);
    const egg = bossLaunch(s, host);
    waitUntil(s, mode === 'early' ? 380 : 377);
    const other = marchingSheep(s, s.time + 2, 1);
    other.kind = 'thrower';
    if (mode === 'thrower') egg.owner = other.uid;
    if (mode === 'missing') egg.owner = 0;
    const hp = host.hp;
    guard(s);
    if (mode === 'ordinary') {
      s.tally.hits = 20;
      s.meter.guard = { atHit: 20, untilTick: s.step + 120 };
    }
    if (mode === 'mercy') s.pony.invuln = s.time + 1;
    const out = playButtons(s);
    assert.equal(out.find((e) => e.type === 'bonk')?.uid, egg.uid, mode);
    assert.equal(
      out.some((e) => e.type === 'hit' || e.type === 'kill'),
      false,
      mode,
    );
    assert.equal(s.enemies.includes(other), true);
    assert.equal(host.hp, hp);
    assert.equal(s.tally.hurts, 0);
  }
});

void test('a command guard returns the last plated boss round before a second arrival can hurt the pony', () => {
  const { s, host } = armedLead(35);
  const egg = bossLaunch(s, host);
  waitUntil(s, 363);
  wound(s, host, host.hp, 'blast', 'good');
  assert.equal(host.hard, true);
  assert.equal(host.hp, 1);
  s.pony.hearts = 1;
  const follower = marchingSheep(s, s.time - 0.45, 1);
  s.tally.hits = 20;
  guard(s);
  const beat = playButtons(s);
  assert.equal(beat.find((e) => e.type === 'hit')?.returned, egg.uid);
  assert.deepEqual(
    beat
      .filter((e) => e.type === 'kill')
      .filter((e) => e.kind === 'boss')
      .map((e) => e.uid),
    [host.uid],
  );
  assert.equal(
    beat.some((e) => e.type === 'bonk' && e.uid === follower.uid),
    false,
  );
  assert.equal(s.tally.hurts, 0);
  assert.equal(s.phase, 'clear');
  assert.equal(s.tally.bosses, 1);
  assert.equal(specialCharge(s), 20);
  assert.equal(s.tally.lastSpecial, undefined);
});

void test('the first uncovered boss projectile after command guard expires hits Buttercup without a counter', () => {
  const { s, host } = barrelBout(29);
  const egg = bossLaunch(s, host);
  waitUntil(s, 368);
  const hp = host.hp;
  s.meter.guard = {
    atHit: 0,
    footwork: { code: 'LLRR.RR', side: 1 },
    untilTick: s.step + 1,
  };
  const out = playButtons(s);
  assert.equal(out.find((e) => e.type === 'hurt')?.uid, egg.uid);
  assert.equal(host.hp, hp);
  assert.equal(
    out.some((e) => e.type === 'footwork' || e.type === 'bonk'),
    false,
  );
});

void test('a paid act bounces a boss shot during the extra breath without a counter or another receipt', () => {
  const { s, host } = armedLead(35);
  const egg = bossLaunch(s, host);
  waitUntil(s, 363);
  const hp = host.hp;
  s.meter.guard = {
    atHit: 0,
    footwork: { code: 'LLRR.RR', side: 1 },
    untilTick: s.step + 1,
  };
  assert.equal(redeemSpecial(s, s.meter.guard), true);
  assert.equal(s.meter.protectedUntil, s.step + 121);
  assert.equal(s.events.pop()?.type, 'footwork');
  const events = playButtons(s);
  assert.deepEqual(
    events.filter((e) => e.type === 'bonk'),
    [{ type: 'bonk', uid: egg.uid, side: egg.side }],
  );
  assert.equal(
    events.some(
      (e) => e.type === 'footwork' || e.type === 'hit' || e.type === 'kill',
    ),
    false,
  );
  assert.equal(host.hp, hp);
  assert.equal(s.tally.hurts, 0);
});
