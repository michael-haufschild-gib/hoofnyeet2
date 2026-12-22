import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import type { FuryState } from '../../src/sim/types/types';
import { BossGauge, Gauge } from '../../src/view/controls/gauge';
import { bossBout, bossLaunch, firstExchange } from '../combat/late-cast';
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

for (const first of ['organCart', 'cuckoo']) {
  void test(`level 157 retires ${first}’s empty plate before the bite and leaves the survivor's wound running`, async (t) => {
    const { s, host } = bossBout(156);
    const guest = s.enemies[1];
    if (!guest) assert.fail('missing Cuckoo');
    firstExchange(s, guest);
    const { hud } = await scoreboard(t, s);
    const short = standsLayout(430, 235);
    const phone = standsLayout(320, 568);
    const start = s.step;
    function draw(tick: number, layout = short) {
      while (s.step < start + tick) stepOnce(s);
      hud.update(s, layout, 0);
    }
    draw(0);
    const [a, b] = hud.view.children.filter((c) => c instanceof BossGauge);
    if (!a || !b) assert.fail('missing paired gauges');
    const [loser, survivor, spent, live] =
      first === host.actor
        ? ([host, guest, a, b] as const)
        : ([guest, host, b, a] as const);
    const corner = [live.x, live.y, live.width];
    const scar = spent.getChildByLabel('broken armour');
    const bruise = live.getChildByLabel('broken armour');
    assert.equal(wound(s, loser, loser.hp, 'kick', 'perfect'), true);
    assert.equal(wound(s, survivor, 5, 'return', 'perfect'), false);
    draw(0);
    draw(6);
    assert.equal(spent.alpha, 1);
    assert.equal(spent.getChildByLabel('armour')?.scale.x, 0);
    assert.equal(scar?.scale.x, 1);
    draw(12);
    assert.ok(Math.abs(scar.scale.x - 0.5) < 0.001);
    draw(15);
    assert.ok(Math.abs(spent.alpha - 0.5) < 0.001);
    draw(18);
    assert.equal(scar.visible, false);
    assert.deepEqual([live.x, live.y, live.width], corner);
    draw(20, phone);
    assert.ok(spent.alpha > 0 && spent.alpha < 0.025);
    draw(21, phone);
    assert.equal(spent.visible, false);
    assert.equal(live.visible, true);
    assert.equal(live.alpha, 1);
    assert.equal(Math.sign(live.x - phone.cx), survivor.side);
    assert.equal(bruise?.visible, true);
    assert.ok(bruise.scale.x > survivor.hp / survivor.maxHp);
    assert.equal(wound(s, survivor, survivor.hp, 'kick', 'perfect'), true);
    draw(22);
    assert.equal(s.phase, 'clear');
    assert.equal(spent.visible, false);
    assert.equal(live.alpha, 1);
    draw(43);
    assert.equal(live.visible, false);
  });
}

for (const level of [2, 157]) {
  void test(`a delayed level ${level} draw keeps the final knockout on its original clock through rotation`, async (t) => {
    const { s, host } = bossBout(level - 1);
    const rivals = s.enemies.filter((e) => e.kind === 'boss');
    firstExchange(s, rivals[1] ?? host);
    const { hud, read } = await scoreboard(t, s);
    read(854, 480);
    const gauges = hud.view.children.filter(
      (c) => c instanceof BossGauge && c.visible,
    );
    assert.equal(gauges.length, level === 157 ? 2 : 1);
    for (const boss of rivals)
      assert.equal(wound(s, boss, boss.hp, 'kick', 'perfect'), true);
    stepOnce(s);
    assert.equal(s.phase, 'clear');
    for (let i = 0; i < 15; i++) stepOnce(s);
    read();
    for (const bar of gauges) {
      assert.ok(Math.abs(bar.alpha - 0.5) < 0.001);
      assert.equal(bar.getChildByLabel('armour')?.scale.x, 0);
    }
    for (let i = 0; i < 6; i++) stepOnce(s);
    read(568, 320);
    for (const bar of gauges) assert.equal(bar.visible, false);
  });
}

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

void test('every boss in the capped duets and solo finale attacks in its own role before a clean kick run wins', () => {
  for (const [level, expected] of [
    [100, 2],
    [105, 2],
    [120, 1],
  ] as const) {
    const { s } = bossBout(level - 1);
    const roles = s.enemies.map((e) => ({ uid: e.uid, armed: e.ammo > 0 }));
    const events = playFury(s, (run) => run.phase === 'clear', 120);
    const victims = events.flatMap((e) =>
      e.type === 'kill' && e.kind === 'boss' ? [e.uid] : [],
    );
    assert.equal(victims.length, expected);
    for (const { uid, armed } of roles) {
      assert.ok(victims.includes(uid));
      const committed = events.some((ev) =>
        armed
          ? ev.type === 'shot' && ev.owner === uid
          : ev.type === 'windup' && ev.uid === uid,
      );
      assert.equal(committed, true);
    }
    assert.equal(s.tally.bosses, expected);
    assert.equal(s.phase, 'clear');
  }
});
