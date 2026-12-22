import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import type { FuryAction } from '../../src/sim/def';
import { specialCost } from '../../src/sim/types/special';
import type { FuryState } from '../../src/sim/types/types';
import { marchingSheep, playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { perfectBot, stepOnce } from '../support/fury-bot';

function advance(s: FuryState, ticks: number) {
  for (let n = 0; n < ticks; n++) stepOnce(s);
}

function union(level: number) {
  const { s, host } = bossBout(level - 1);
  const hatch = host.bout;
  if (hatch?.kind !== 'hatch') throw new Error('Missing doorway');
  const staff = () => s.enemies.filter((e) => e.job === 'union');
  return { s, host, hatch, staff };
}

void test('two real employees leave the chart one time and a perfect drive bowls the second without wounding the ship', () => {
  const { s, host, staff, hatch } = union(5);
  const wages = s.chart.map((n) => n.actor);
  assert.equal(wages.length, 4);
  advance(s, 145);
  const list = staff();
  assert.equal(hatch.sent, 2);
  assert.deepEqual(
    list.map((e) => e.owner),
    [host.uid, host.uid],
  );
  assert.deepEqual(
    [...s.chart, ...list].map((e) => e.actor).sort(),
    wages.sort(),
  );
  const front = list[0];
  const rear = list[1];
  if (!front || !rear) assert.fail('missing shift');
  assert.ok(rear.at - front.at >= 0.33);
  advance(s, 128);
  const drive = playButtons(s, 'L').find((ev) => ev.type === 'hit');
  assert.equal(drive?.uid, front.uid);
  assert.equal(drive?.grade, 'perfect');
  advance(s, 2);
  const roll = stepOnce(s).find((ev) => ev.type === 'bowled');
  assert.deepEqual([roll?.source, roll?.uid], [front.uid, rear.uid]);
  assert.equal(host.hp, host.maxHp);
  assert.equal(staff().length, 0);
});

void test('the empty doorway admits a third employee on a miss but a kick jams that release', () => {
  for (const jam of [true, false]) {
    const { s, hatch } = union(5);
    for (let tick = 1; tick <= 420; tick++) {
      const kick = tick === 244 || tick === 290 || (jam && tick === 352);
      playButtons(s, ...(kick ? (['L'] as const) : []));
      if (tick === 352) assert.equal(hatch.move, jam ? 'jammed' : 'door');
    }
    assert.equal(hatch.sent, jam ? 2 : 3);
    assert.equal(s.tally.hurts, jam ? 0 : 1);
  }
});

void test('a lethal interception wins on entry without spending a single ticket or releasing a passenger', () => {
  const { s, host, hatch } = union(5);
  assert.equal(wound(s, host, host.hp, 'special', 'perfect'), false);
  advance(s, 144);
  assert.equal(s.tally.bosses, 0);
  const events = stepOnce(s);
  assert.equal(s.phase, 'clear');
  assert.equal(events.find((ev) => ev.type === 'kill')?.uid, host.uid);
  assert.equal(
    events.some((ev) => ev.type === 'spawn'),
    false,
  );
  assert.equal(hatch.sent, 0);
  assert.equal(s.tally.bosses, 1);
});

void test('a living bank or bystander keeps its space through entry and blocks the whole release', () => {
  for (const kind of ['pinata', 'vip'] as const) {
    const { s, host, hatch } = union(5);
    const saved = marchingSheep(s, s.time + 3, host.side);
    saved.kind = kind;
    if (kind === 'pinata') saved.actor = 'piggy';
    const list = s.chart.length;
    const booked = saved.at;
    advance(s, 165);
    assert.equal(s.enemies.includes(saved), true);
    assert.equal(saved.at, booked);
    assert.equal(s.chart.length, list);
    assert.equal(hatch.sent, 0);
    assert.equal(host.path.type, 'lunge');
  }
});

void test('an ordinary SPECIAL crosses both staff, catches the partner, then jams the exposed door on the other lane', () => {
  const { s, hatch, host } = union(39);
  s.tally.hits = specialCost(s.stop);
  advance(s, 147);
  const strikes = [];
  for (let i = 148; i <= 410; i++) {
    const events = i === 148 ? playButtons(s, 'S') : stepOnce(s);
    for (const ev of events) {
      if (ev.type === 'kill' && ev.cause === 'special')
        strikes.push([i, ev.uid]);
      if (ev.type === 'hit' && ev.kind === 'boss') strikes.push([i, ev.uid]);
    }
    if (i === 324) assert.equal(hatch.move, 'jammed');
  }
  assert.deepEqual(strikes, [
    [221, 3],
    [227, 4],
    [272, 2],
    [324, host.uid],
  ]);
  assert.equal(hatch.sent, 2);
  assert.equal(s.tally.hurts, 0);
});

void test('a paid POWER on the open gangplank hits real workers and leaves both bosses in play', () => {
  const { s, staff, hatch } = union(39);
  s.tally.hits = specialCost(s.stop);
  const line = new Map<number, FuryAction>([
    [127, 'L'],
    [142, 'L'],
    [157, 'P'],
    [172, 'S'],
  ]);
  const hits = [];
  for (let tick = 1; tick <= 220; tick++) {
    const key = line.get(tick);
    const events = key ? playButtons(s, key) : stepOnce(s);
    if (tick === 132) assert.equal(staff().length, 2);
    for (const ev of events)
      if (ev.type === 'kill') hits.push([tick, ev.uid, ev.cause]);
  }
  assert.deepEqual(hits, [[218, 3, 'special']]);
  assert.equal(hatch.sent, 2);
  assert.equal(staff().length, 1);
  assert.equal(s.enemies.filter((e) => e.kind === 'boss').length, 2);
  assert.equal(s.tally.hurts, 0);
});

void test('a close answer takes the pair all the way through the original caught rail and the shared knockout', () => {
  const { s } = bossBout(41);
  const start = s.step;
  const finale = [];
  for (let i = 0; i < 3600 && s.phase === 'boss'; i++) {
    const presses: FuryAction[] = [];
    perfectBot(s, (key) => presses.push(key));
    for (const ev of playButtons(s, ...presses))
      if (ev.type === 'kill' && ev.duel) finale.push([ev.uid, ev.duel.stage]);
  }
  assert.equal(s.phase, 'clear');
  assert.deepEqual(finale, [
    [2, 'rail'],
    [1, 'clash'],
  ]);
  assert.equal(s.tally.hurts, 0);
  assert.equal(s.tally.bosses, 2);
  assert.equal(s.step - start, 2244);
});

function survivingPanels(level: number, clock: number) {
  const { s } = bossBout(level - 1, 11, clock);
  s.pony.invuln = s.time + 9;
  const times = [];
  for (let i = 1; i <= 900; i++) {
    for (const ev of stepOnce(s)) {
      if (ev.type === 'rampart') times.push([i, ev.stage]);
      if (ev.type !== 'shot') continue;
      const shot = s.enemies.find((e) => e.uid === ev.uid);
      if (shot?.hard) times.push([i, ev.owner]);
    }
  }
  return times;
}

void test('each surviving slab travels in a real tin shot after the rolling and cooking attacks even on Continue', () => {
  for (const entry of [0, 249891]) {
    assert.deepEqual(survivingPanels(40, entry), [
      [600, 'spill'],
      [714, 1],
      [790, 1],
      [863, 2],
    ]);
    assert.deepEqual(survivingPanels(200, entry), [
      [600, 'spill'],
      [671, 1],
      [740, 2],
      [810, 2],
      [880, 2],
    ]);
  }
});

void test('a nuke booked on entry still lands after its sweep expires, without inventing a projectile in the pan', () => {
  const { s } = bossBout(55, 11, 0, ['auditor']);
  const host = s.enemies[1];
  if (!host) assert.fail('Missing hand of Cod');
  s.meter.armed = true;
  s.meter.meter = 1;
  s.meter.weapon = 'nuke';
  const start = s.step;
  playButtons(s, host.side === 1 ? 'R' : 'L');
  assert.equal(host.intercepted?.damage, 30);
  assert.equal(host.hp, 23);
  assert.equal(host.ammo, 0);
  const hits = [];
  for (let i = 1; i < 170; i++) {
    for (const event of stepOnce(s)) {
      if (event.type !== 'kill' || event.kind !== 'boss') continue;
      hits.push([s.step - start, event.uid, event.cause, event.backfire]);
    }
  }
  assert.ok(s.meter.sweep.until < s.time - 11 / 120);
  assert.deepEqual(hits, [[159, host.uid, 'super', undefined]]);
  assert.equal(s.tally.bosses, 1);
  assert.equal(s.enemies.filter((e) => e.kind === 'boss').length, 1);
});
