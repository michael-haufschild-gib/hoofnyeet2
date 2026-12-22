import assert from 'node:assert/strict';
import test from 'node:test';
import { nextBeat } from '../../src/sim/combat/paths';
import { kickable } from '../../src/sim/combat/kick';
import { lobSpan } from '../../src/sim/combat/scripts';
import { tapFury } from '../../src/sim/sim';
import { specialCost } from '../../src/sim/types/special';
import type { Enemy, FuryState } from '../../src/sim/types/types';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';

function wait(s: FuryState, done: () => boolean) {
  for (let n = 0; n < 600 && !done(); n++) stepOnce(s);
  assert.ok(done(), 'no opportunity at ' + s.step);
}

function pair(level: number, seed = 11) {
  const { host, s } = bossBout(level - 1, seed);
  const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
  if (!guest) throw new Error('No second on ' + level);
  return { s, host, guest };
}

function hoof(s: FuryState, e: Enemy) {
  const previous = e.hp;
  tapFury(s, e.side);
  const hit = stepOnce(s).find((ev) => ev.type === 'hit' && ev.uid === e.uid);
  assert.equal(hit?.type, 'hit', e.actor + ' was not touched at ' + s.step);
  assert.ok(e.hp < previous);
}

void test('each lane keeps at least the opening reply time of the original pitch, including the stolen wheel', () => {
  for (const level of [4, 5, 6, 7, 8, 10, 13, 21, 30, 32, 37, 50, 200]) {
    const { s, host } = bossBout(level - 1);
    assert.equal(host.ammo, level === 50 ? 1 : 0);
    const principals = s.enemies.filter((e) => e.kind === 'boss');
    for (const e of principals) {
      const rest = e === host ? 0 : s.grid.beat;
      const ready = e.born + 3 * s.grid.beat + 0.16 + rest;
      const earliest = nextBeat(s.grid, ready + lobSpan(s.grid.beat));
      wait(s, () => e.count >= 1);
      assert.ok(e.at >= earliest - 1e-6, e.actor + ' rushed its first contact');
      for (const extra of s.enemies.filter((a) => a.job && a.owner === e.uid))
        assert.ok(extra.at >= earliest - 1e-6, e.actor + ' rushed its crew');
    }
  }
});

void test('a well-timed guest interruption cannot take an already offered pan handle out of reach', () => {
  const { s, host, guest } = pair(200);
  wait(s, () => kickable(s, host, host.side) && kickable(s, guest, guest.side));
  const chef = host.bout;
  if (chef?.kind !== 'pan') assert.fail('Missing iron pan');
  hoof(s, guest);
  assert.equal(chef.flips, 1);
  const toss = s.time;
  assert.equal(chef.flipped, toss);
  assert.equal(kickable(s, host, host.side), true);
  hoof(s, host);
  assert.equal(chef.flips, 2);
  assert.equal(chef.flipped, toss);
  assert.equal(s.tally.hurts, 0);
});

void test('a paid guard withdrawing the second keeps the rolling wheel available instead of returning it untouched', () => {
  const { host, guest, s } = pair(53);
  const wheel = host.bout;
  if (wheel?.kind !== 'wheel') assert.fail('No wheel');
  wait(s, () => host.count === 1);
  s.tally.hits = specialCost(s.stop);
  for (const key of ['L', 'R', 'R', 'L', 'P', 'R', 'S'] as const) {
    playButtons(s, key);
    for (let i = 1; i < 10; i++) stepOnce(s);
  }
  assert.equal(s.meter.special?.footwork?.code, 'LRRL.RR');
  wait(s, () => wheel.taps === 1 && guest.bout?.move === 'slip');
  assert.equal(wheel.move, 'slow');
  assert.equal(kickable(s, host, host.side), true);
  hoof(s, host);
  assert.equal(wheel.taps, 2);
  assert.equal(wheel.move, 'stall');
});

void test('the first cake still teaches the return before Jawbreaker bites instead of pitching again', () => {
  const { s, host } = bossBout(1);
  assert.equal(host.ammo, 1);
  const cake = () =>
    s.enemies.find((e) => e.owner === host.uid && e.kind === 'shot');
  wait(s, () => !!cake() && s.time >= (cake()?.at ?? s.time + 1));
  const first = cake();
  if (!first) throw new Error('Missing cake');
  assert.equal(first.actor, 'cake');
  tapFury(s, first.side);
  assert.ok(
    stepOnce(s).some((e) => e.type === 'hit' && e.returned === first.uid),
  );
  wait(s, () => kickable(s, host, host.side));
  // The return repelled the first bite. The second is a fresh, live lunge.
  assert.equal(host.bout, undefined);
  assert.equal(host.count, 3);
  assert.equal(host.path.type, 'lunge');
  assert.equal(s.tally.hurts, 0);
});

void test('the first stolen wheel and the reversed cheese each dislodge a real returnable weapon', () => {
  for (const level of [8, 37]) {
    const { s, host } = bossBout(level - 1);
    const entered = s.step;
    const shot = () =>
      s.enemies.find((e) => e.kind === 'shot' && e.owner === host.uid);
    const presses: string[] = [];
    for (let i = 0; i < 550 && !shot(); i++) {
      for (const e of s.enemies) {
        if (s.pony.locks[e.side] > s.time || !kickable(s, e, e.side)) continue;
        presses.push(e.actor);
        tapFury(s, e.side);
      }
      stepOnce(s);
    }
    assert.equal(presses[0], level === 8 ? 'turkey' : 'cuckoo');
    const round = shot();
    if (!round)
      assert.fail('missing return on ' + level + ' by ' + (s.step - entered));
    assert.equal(round.actor, level === 8 ? 'tomato' : 'beatingHeart');
    assert.equal(host.ammo, 0);
    assert.ok(host.bout && host.bout.hit >= host.born);
  }
});

void test('a live hoof under a pending POWER breaks only its own sleeve before the command has struck', () => {
  const { host, s } = bossBout(20, 2);
  const suit = host.bout;
  if (suit?.kind !== 'suit') assert.fail('Missing sleeves');
  wait(s, () => host.count === 1);
  const start = Math.round(host.at * 120) - 95;
  for (const key of ['L', 'L', 'P', 'S'] as const) {
    while (s.step < start - 1) stepOnce(s);
    playButtons(s, key);
    for (let i = 1; i < 15; i++) stepOnce(s);
  }
  assert.equal(s.meter.special?.footwork?.code, 'LLRR.LL');
  wait(s, () => kickable(s, host, host.side));
  const hp = host.hp;
  hoof(s, host);
  assert.equal(host.hp, hp - 1);
  assert.deepEqual([suit.left, suit.right], [false, true]);
  assert.equal(s.meter.special?.caught.includes(host.uid), false);
});

void test('a surviving second crosses the empty perch once and becomes a solo threat on the new side', () => {
  const { s, host, guest } = pair(14, 7);
  const home = guest.side;
  host.hp = 1;
  wait(s, () => kickable(s, host, host.side));
  hoof(s, host);
  assert.equal(s.tally.bosses, 1);
  wait(s, () => kickable(s, guest, guest.side));
  hoof(s, guest);
  wait(s, () => guest.path.type === 'arc');
  wait(s, () => kickable(s, guest, guest.side));
  assert.equal(guest.side, -home);
  assert.equal(guest.bout?.move, 'solo');
  hoof(s, guest);
  assert.equal(s.tally.hurts, 0);
});

void test('an early body blow and a late return visit change which arm or foot has to be countered', () => {
  const attacks = [14, 38].map((level) => {
    const { s, host } = pair(level);
    wait(s, () => host.count === 1);
    if (host.path.type !== 'lunge') throw new Error('No swing');
    return [host.bout?.move, host.path.span];
  });
  assert.deepEqual(attacks, [
    ['jab', 0.45],
    ['low', 0.55],
  ]);
});
