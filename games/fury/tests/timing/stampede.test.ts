import assert from 'node:assert/strict';
import test from 'node:test';
import { realmAt, WAVES } from '../../src/sim/content/realms';
import { flipOver } from '../../src/sim/combat/paths';
import { kickable } from '../../src/sim/combat/kick';
import { rampage, startRampage, stokeRage } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { RAMPAGE_TIME, SPAWN, STEP, STRIKE } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { marchingSheep, playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { playFury, stepOnce } from '../support/fury-bot';

function openLane(stop: number) {
  const seed = 11;
  const resume = { ...createFury({ seed }).checkpoint, stop, rage: 1 };
  const s = createFury({ seed, resume });
  s.phase = 'wave';
  // An ordinary visitor still owns the end of this wave.
  marchingSheep(s, 15, -1);
  marchingSheep(s, 0.025, 1);
  playButtons(s, 'R');
  assert.equal(s.tally.hits, 1);
  return s;
}

void test('an earned Rampage expires once on the 960th tick at levels 2 and 100', () => {
  for (const stop of [1, 99]) {
    const s = openLane(stop);
    const start = s.step;
    assert.equal(rampage(s), true);
    assert.equal(Math.round((s.meter.until - s.time) / STEP), 960);
    for (let i = 1; i < 960; i++) {
      const events = i % 30 === 0 ? playButtons(s, 'L', 'R') : stepOnce(s);
      assert.equal(
        events.some((e) => e.type === 'rampage'),
        false,
      );
    }
    assert.equal(s.step, start + 959);
    assert.equal(rampage(s), true);
    assert.deepEqual(
      stepOnce(s).filter((e) => e.type === 'rampage'),
      [{ type: 'rampage', on: false }],
    );
    assert.equal(rampage(s), false);
    assert.equal(s.meter.until, 0);
    assert.equal(
      stepOnce(s).some((e) => e.type === 'rampage'),
      false,
    );
  }
});

function company(s: FuryState) {
  return s.enemies.filter((e) => e.parade);
}

void test('a landed kick starts the level two rush at both edges and brings local faces into real hoof range within one second', () => {
  const s = openLane(1);
  assert.equal(rampage(s), true);
  const born = stepOnce(s);
  const pair = company(s);
  assert.deepEqual(
    pair.map((e) => e.side),
    [-1, 1],
  );
  assert.deepEqual(
    born.filter((e) => e.type === 'spawn').map((e) => e.uid),
    pair.map((e) => e.uid),
  );
  const cast = realmAt(s.route, s.stop).cast.grunt;
  for (const e of pair) {
    assert.ok(cast.includes(e.actor));
    assert.ok(Math.abs(e.d - SPAWN) < 1e-7);
    assert.equal(kickable(s, e, e.side), false);
  }
  while (s.step < 120 && !pair.every((e) => kickable(s, e, e.side)))
    stepOnce(s);
  assert.ok(s.step < 120);
  const hits = playButtons(s, 'L', 'R');
  for (const target of pair) {
    const kill = hits.find((e) => e.type === 'kill' && e.uid === target.uid);
    assert.ok(kill?.type === 'kill');
    assert.equal(kill.cause, 'rampage');
  }
  assert.equal(s.tally.kills, 3);
});

void test('the rush tapers as the regular cast grows, stops by level eight and leaves no attackers behind at expiry', () => {
  const counts = [];
  for (const stop of [0, 1, 2, 3, 4, 5, 6, 7, 19]) {
    const s = openLane(stop);
    const born = new Set<number>();
    let peak = 0;
    while (s.step < 1201) {
      stepOnce(s);
      const live = company(s);
      for (const e of live) {
        born.add(e.uid);
        assert.ok(s.meter.until - e.at >= 0.5 - 1e-8);
      }
      peak = Math.max(peak, live.length);
      if (!rampage(s)) assert.equal(live.length, 0);
    }
    counts.push(born.size);
    assert.ok(peak <= 5);
    assert.equal(s.tally.hurts, 0);
  }
  assert.deepEqual(counts, [28, 30, 29, 20, 21, 15, 16, 0, 0]);
});

void test('a VIP or a juggling pig reserves its lane and the opposite side still joins the rush', () => {
  for (const kind of ['vip', 'pinata'] as const) {
    const s = openLane(1);
    const guest = marchingSheep(s, 2, 1);
    guest.kind = kind;
    if (kind === 'pinata') guest.actor = 'piggy';
    for (let tick = 0; tick < 96; tick++) {
      stepOnce(s);
      assert.equal(
        company(s).some((e) => e.side === 1),
        false,
      );
    }
    assert.equal(s.enemies.includes(guest), true);
    assert.equal(
      company(s).some((e) => e.side === -1),
      true,
    );
  }
});

void test('a juggled bank crossing Buttercup reserves both sides until it lands and lets the other line restart', () => {
  const s = openLane(5);
  const bank = marchingSheep(s, 1, 1);
  bank.kind = 'pinata';
  bank.actor = 'biggles';
  flipOver(bank, s.time, 0.65, STRIKE);
  for (let i = 0; i < 75; i++) {
    stepOnce(s);
    assert.equal(bank.path.type, 'arc');
    assert.equal(company(s).length, 0);
  }
  for (let i = 0; i < 122; i++) stepOnce(s);
  assert.ok(company(s).length > 0);
});

void test('a fast local passing an older walker wears a different face in that lane', () => {
  const s = openLane(1);
  const older = s.enemies[0];
  assert.ok(older?.actor === 'sheep');
  older.actor = 'butter';
  stepOnce(s);
  const extra = company(s).find((e) => e.side === older.side);
  assert.equal(extra?.actor, 'frosty');
});

void test('the last normal visitor still rings the bell and a passing rush neither delays the headliner nor cuts its entrance', () => {
  const s = openLane(1);
  stepOnce(s);
  const ordinary = s.enemies.find((e) => !e.parade);
  assert.ok(ordinary?.kind === 'grunt');
  ordinary.at = s.time + 0.045;
  s.wave = WAVES - 1;
  for (let tick = 0; tick < 15; tick++) stepOnce(s);
  playButtons(s, 'L');
  assert.equal(s.phase, 'lull');
  const visitors = company(s);
  assert.ok(visitors.length > 0);
  const before = s.uid;
  for (let tick = 0; tick < 48; tick++) stepOnce(s);
  assert.equal(s.phase, 'boss');
  assert.ok(visitors.some((e) => s.enemies.includes(e)));
  const host = s.enemies.find((e) => e.kind === 'boss');
  assert.ok(host?.kind === 'boss');
  assert.equal(host.uid, before + 1);
  bossLaunch(s, host);
  assert.equal(company(s).length, 0);
  for (let tick = 0; tick < 90; tick++) stepOnce(s);
  assert.ok(company(s).length > 0);
});

void test('an early boss with one exchange left banks a full meter through the win until the first press on the next stage', () => {
  const { s, host } = bossBout(1);
  const shot = bossLaunch(s, host);
  host.hp = 3;
  stokeRage(s, 1);
  assert.deepEqual([s.meter.rage, s.meter.until], [1, 0]);
  while (shot.d > 98 && s.step < 500) stepOnce(s);
  playButtons(s, shot.side === 1 ? 'R' : 'L');
  const events = playFury(s, (now) => now.stop === 2);
  assert.equal(s.checkpoint.rage, 1);
  assert.equal(
    events.some((ev) => ev.type === 'rampage'),
    false,
  );
  const cold = createFury({ seed: s.seed, resume: s.checkpoint });
  playFury(cold, (now) => rampage(now));
  assert.equal(
    Math.round((cold.meter.until - cold.time) / STEP),
    RAMPAGE_TIME * 120,
  );
  assert.equal(cold.meter.rage, 0);
});

void test('a delayed extra cannot bite after expiry while the next ordinary attacker can', () => {
  const s = openLane(1);
  stepOnce(s);
  const e = company(s)[0];
  assert.ok(e?.parade);
  startRampage(s, STEP);
  e.at = -0.5;
  stepOnce(s);
  assert.equal(s.enemies.includes(e), false);
  assert.equal(s.tally.hurts, 0);
  marchingSheep(s, s.time - 0.5, -1);
  stepOnce(s);
  assert.equal(s.tally.hurts, 1);
});
