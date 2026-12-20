import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import type { FuryState } from '../../src/sim/types/types';
import { Gauge } from '../../src/view/controls/gauge';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { scoreboard, standsLayout } from '../controls/stand-fixture';
import { playFury, stepOnce } from '../support/fury-bot';

function armour(s: FuryState) {
  return s.enemies
    .filter((e) => e.kind === 'boss')
    .map((e) => {
      assert.equal(e.hp, e.maxHp, e.actor);
      return e.hp;
    });
}

void test('bosses keep their opening tour, then gain armour up to four times their own share at level 100', () => {
  for (const [level, expected] of [
    [1, [6]],
    [7, [12]],
    [9, [7, 6]],
    [12, [18]],
    [13, [9, 8]],
    [16, [10, 9]],
    [20, [11, 10]],
    [24, [31]],
    [25, [16, 13]],
    [34, [19, 16]],
    [50, [37, 30]],
    [56, [40, 33]],
    [75, [63, 54]],
    [96, [178]],
    [99, [99, 79]],
    [100, [100, 80]],
    [101, [100, 80]],
    [108, [200]],
    [200, [168, 140]],
  ] as const) {
    const { s } = bossBout(level - 1);
    assert.deepEqual(armour(s), expected, 'level ' + level);
  }
});

void test('level 100 keeps the Auditor discount on both bosses even after multiple retries', () => {
  for (const tries of [0, 1, 8]) {
    const { s } = bossBout(99, 19, 0, ['auditor'], tries);
    assert.equal(s.checkpoint.tries, tries);
    assert.deepEqual(armour(s), [64, 56]);
  }
});

void test('both level 100 gauges follow their own armour through the half-health turn on a phone', async (t) => {
  const { s, host } = bossBout(99);
  const guest = s.enemies[1];
  if (!guest) assert.fail('missing partner');
  const { hud } = await scoreboard(t, s);
  const layout = standsLayout(320, 568);
  hud.update(s, layout, 1 / 60);
  const bars = hud.view.children.filter((c) => c instanceof Gauge).slice(2);
  const fractions = () =>
    bars.map((bar) => bar.getChildByLabel('armour')?.scale.x);
  assert.deepEqual(fractions(), [1, 1]);
  bossLaunch(s, guest);
  wound(s, host, 49, 'kick', 'perfect');
  wound(s, guest, 40, 'kick', 'perfect');
  hud.update(s, layout, 1 / 60);
  assert.deepEqual(fractions(), [0.51, 0.5]);
  assert.deepEqual(
    bars.map((bar) => bar.title.tint),
    [0xfff5e6, 0xffe185],
  );
  wound(s, host, 1, 'return', 'perfect');
  hud.update(s, standsLayout(568, 320), 1 / 30);
  assert.deepEqual(fractions(), [0.5, 0.5]);
  assert.deepEqual(
    bars.map((bar) => bar.title.tint),
    [0xffe185, 0xffe185],
  );
});

function firstRecovery(remaining: number) {
  const { s, host } = bossBout(99);
  bossLaunch(s, host);
  wound(s, host, host.hp - remaining, 'kick', 'perfect');
  for (let tick = 0; tick < 720; tick++) {
    stepOnce(s);
    if (host.path.type === 'lunge') return (host.next - host.at) / s.grid.beat;
  }
  assert.fail('the Postmaster never charged');
}

void test('level 100 halves the Postmaster’s recovery on the hit that leaves fifty of his hundred points', () => {
  assert.ok(Math.abs(firstRecovery(51) - 0.8) < 1e-7);
  assert.ok(Math.abs(firstRecovery(50) - 0.4) < 1e-7);
});

void test('every boss in the capped duets and solo finale fires before a clean kick run wins', () => {
  for (const [level, expected] of [
    [100, 2],
    [105, 2],
    [120, 1],
  ] as const) {
    const { s } = bossBout(level - 1);
    const events = playFury(s, (run) => run.phase === 'clear', 120);
    const shooters = new Set(
      events.filter((e) => e.type === 'shot').map((e) => e.owner),
    );
    const victims = events.flatMap((e) =>
      e.type === 'kill' && e.kind === 'boss' ? [e.uid] : [],
    );
    assert.equal(victims.length, expected);
    for (const uid of victims) assert.equal(shooters.has(uid), true);
    assert.equal(s.tally.bosses, expected);
    assert.equal(s.phase, 'clear');
  }
});
