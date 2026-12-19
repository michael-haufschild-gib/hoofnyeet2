import assert from 'node:assert/strict';
import test from 'node:test';
import { tinGuard } from '../../src/sim/combat/carry';
import { kickable } from '../../src/sim/combat/kick';
import type { FuryState } from '../../src/sim/types/types';
import { playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';

function punchAt(s: FuryState, tick: number, key: 'L' | 'R') {
  while (s.step < tick - 1 && s.phase === 'boss') playButtons(s);
  assert.equal(s.step, tick - 1);
  return playButtons(s, key);
}

void test('level 28 caps only the closing round of each headliner’s opening volley', () => {
  const earlier = bossBout(26);
  assert.equal(bossLaunch(earlier.s, earlier.host).hard, undefined);
  const { s, host } = bossBout(27);
  const first = bossLaunch(s, host);
  assert.deepEqual([first.actor, first.hard, host.ammo], ['stampEgg', true, 0]);
  const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
  if (!guest) assert.fail('Missing guest');
  const bare = bossLaunch(s, guest);
  assert.deepEqual(
    [bare.actor, bare.hard, guest.ammo],
    ['clawPod', undefined, 1],
  );
  while (s.step < 264) playButtons(s);
  const last = s.enemies.find((e) => e.owner === guest.uid && e !== bare);
  assert.deepEqual([last?.actor, last?.hard, guest.ammo], ['clawPod', true, 0]);
  while (s.step < 380 && s.phase === 'boss') playButtons(s);
  const plain = bossLaunch(s, host);
  assert.equal(s.step, 598);
  assert.deepEqual([plain?.actor, plain?.hard], ['stampEgg', undefined]);
});

void test('the Postmaster’s tin egg blocks one tick before recovery and flies back on the first open tick', () => {
  for (const tick of [306, 307]) {
    const { s, host } = bossBout(27);
    const egg = bossLaunch(s, host);
    const miss = punchAt(s, 256, 'L');
    assert.equal(miss.find((e) => e.type === 'kick')?.grade, 'whiff');
    const counter = punchAt(s, tick, 'L');
    assert.equal(
      counter.find((e) => e.type === 'clang')?.uid,
      tick === 306 ? egg.uid : undefined,
    );
    const back = counter
      .filter((e) => e.type === 'hit')
      .find((e) => e.returned === egg.uid);
    assert.equal(back?.uid, tick === 307 ? host.uid : undefined);
    const other = punchAt(s, 349, 'R');
    assert.equal(other.find((e) => e.type === 'kick')?.grade, 'perfect');
    while (s.step < 380) playButtons(s);
    assert.equal(s.tally.hurts, tick === 306 ? 1 : 0);
  }
});

function charge(miss: number) {
  const { s, host } = bossBout(29);
  punchAt(s, 303, 'L');
  punchAt(s, 341, 'R');
  const out = punchAt(s, miss, 'L');
  assert.equal(out.find((e) => e.type === 'kick')?.grade, 'whiff');
  while (s.step < 455) playButtons(s);
  assert.equal(host.actor, 'exorcyst');
  assert.equal(kickable(s, host, -1), true);
  return { s, host };
}

void test('a level 30 charge keeps its full counter window and punishes a rushed hoof on contact', () => {
  for (const miss of [402, 403]) {
    const { s, host } = charge(miss);
    const hp = host.hp;
    const out = playButtons(s, 'L');
    const glance = out.find((e) => e.type === 'clang');
    assert.equal(glance?.uid, miss === 403 ? host.uid : undefined);
    assert.equal(hp - host.hp, miss === 403 ? 0 : 2);
    assert.equal(s.tally.hurts, 0);
    while (s.step < 487) playButtons(s);
    assert.equal(s.tally.hurts, 0);
    const hit = playButtons(s).find((e) => e.type === 'hurt');
    assert.equal(hit?.uid, miss === 403 ? host.uid : undefined);
  }
});

void test('the charging boss keeps the plate separate from bracing and always yields to an earned move', () => {
  const { s, host } = charge(420);
  assert.equal(host.hard, undefined);
  assert.equal(tinGuard(s, host), 'braced');
  s.stop = 28;
  assert.equal(tinGuard(s, host), null);
  s.stop = 29;
  s.meter.until = s.time + 1;
  assert.equal(tinGuard(s, host), null);
  s.meter.until = 0;
  s.tally.hits = 10;
  s.tally.drawnSpecial = 'dung';
  const cast = playButtons(s, 'S');
  assert.equal(cast.find((e) => e.type === 'special')?.stage, 'fire');
  assert.equal(tinGuard(s, host), null);
  const out = playButtons(s, 'L');
  assert.equal(out.find((e) => e.type === 'kick')?.grade, 'perfect');
  assert.equal(out.find((e) => e.type === 'hit')?.uid, host.uid);
  assert.equal(s.tally.hurts, 0);
});
