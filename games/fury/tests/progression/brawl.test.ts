import assert from 'node:assert/strict';
import test from 'node:test';
import { autoInSight } from '../../src/sim/combat/supers';
import { startRampage } from '../../src/sim/combat/slay';
import { BACK_ROW } from '../../src/sim/gear/crew';
import { createFury, stepFury } from '../../src/sim/sim';
import { NEVER, STEP } from '../../src/sim/tuning';
import { marchingSheep } from '../combat/entrants';
import { stageWave, venueTick } from '../combat/venue-run';

function lineup(seed: number, level: number, wave: number) {
  const resume = { ...createFury({ seed }).checkpoint, stop: level - 1 };
  const s = createFury({ seed, resume });
  if (wave) {
    s.phase = 'lull';
    s.wave = wave;
    s.since = -1;
  }
  while (!s.chart.length && s.step < 150) stepFury(s);
  return s;
}

void test('the first three lessons keep their count-in and the next 21 worlds open with both lanes in play', () => {
  for (const seed of [11, 742, 1000, 1196, 2641]) {
    for (const level of [1, 2, 3])
      assert.equal(lineup(seed, level, 0).step, 144);
    for (let level = 4; level <= 24; level++) {
      const s = lineup(seed, level, 0);
      assert.equal(s.step, 66);
      const first = Math.min(...s.chart.map((n) => n.at));
      const last = Math.max(...s.chart.map((n) => n.at));
      const rush = s.chart.filter((n) => n.at < first + 3.9 * s.grid.beat);
      assert.ok(first < 3);
      assert.ok(rush.length >= 6);
      assert.deepEqual(new Set(rush.map((n) => n.side)), new Set([-1, 1]));
      if (level > 7) assert.ok(last - first > 8.5);
    }
  }
});

void test('level four leaves room for a first catch then sends both lanes past the single pig before the boss', () => {
  for (const seed of [13, 742, 2641, 1050130970]) {
    const s = lineup(seed, 4, 1);
    const banks = s.chart.filter((n) => n.kind === 'pinata');
    assert.deepEqual(
      banks.map((n) => n.actor),
      ['piggy'],
    );
    const bank = banks[0];
    if (!bank) assert.fail('no piggy');
    const file = s.chart.filter((n) => n.at > bank.at && n.kind !== 'vip');
    assert.ok(file.length >= 6);
    const traffic = file.map((n) => [
      Math.round((n.at - bank.at) / s.grid.beat),
      n.side,
    ]);
    assert.ok(
      traffic.some(([beat, side]) => beat === 3 && side === -bank.side),
    );
    assert.ok(traffic.some(([beat, side]) => beat === 5 && side === bank.side));
  }
});

void test('a paid AUTO ignores the empty lane and a new arrival walks into the running weapon before dying', () => {
  const s = stageWave(4);
  s.meter.weapon = 'chipper';
  s.meter.armed = true;
  const lead = marchingSheep(s, 1, 1);
  const tail = marchingSheep(s, 2.33, 1);
  const wrong = venueTick(s, 'L');
  assert.equal(
    wrong.some((e) => e.type === 'super'),
    false,
  );
  assert.equal(s.meter.armed, true);
  assert.equal(autoInSight(s, 1), true);
  const fire = venueTick(s, 'R');
  assert.equal(fire.find((e) => e.type === 'super')?.weapon, 'chipper');
  assert.deepEqual(
    fire.filter((e) => e.type === 'kill').map((e) => e.uid),
    [lead.uid],
  );
  assert.ok(tail.d > BACK_ROW);
  const receipt = [];
  for (let i = 0; i < 156; i++) {
    for (const event of venueTick(s)) {
      if (event.type === 'kill')
        receipt.push([event.uid, event.cause, Math.round(Math.abs(event.x))]);
    }
  }
  assert.deepEqual(receipt, [[tail.uid, 'super', 340]]);
  assert.equal(s.meter.sweep.chain, 2);
});

void test('a stored nuke waits for a real target on either side and preserves the visible bank', () => {
  const s = stageWave(4);
  s.meter.weapon = 'nuke';
  s.meter.armed = true;
  const bank = marchingSheep(s, 1, 1);
  bank.kind = 'pinata';
  bank.actor = 'piggy';
  bank.flips = 5;
  const late = marchingSheep(s, 2.33, 1);
  venueTick(s, 'L');
  assert.equal(s.meter.armed, true);
  assert.equal(autoInSight(s, -1), false);
  for (let i = 0; i < 90; i++) venueTick(s);
  assert.equal(autoInSight(s, -1), true);
  const out = venueTick(s, 'L');
  assert.deepEqual(
    out.filter((e) => e.type === 'kill').map((e) => e.uid),
    [late.uid],
  );
  assert.equal(s.enemies[0]?.uid, bank.uid);
  assert.equal(bank.flips, 5);
});

void test('a landed hoof earns two or three recovery beats plus a practice bonus until heavy blows begin', () => {
  function recovery(level: number, ticks: number, count: number, time = 22) {
    const s = stageWave(level);
    s.grid.beat = 0.5;
    s.pony.hearts--;
    s.pony.mendAt = time;
    if (count > 1) startRampage(s, 1);
    for (let i = 0; i < count; i++) marchingSheep(s, ticks * STEP, 1);
    venueTick(s, 'R');
    return s.pony.mendAt;
  }
  assert.equal(recovery(1, 1, 1), 8.625);
  assert.equal(recovery(2, 1, 1), 9.25);
  assert.equal(recovery(3, 1, 1), 9.875);
  assert.equal(recovery(4, 1, 0), 22);
  assert.equal(recovery(4, 18, 1), 11);
  assert.equal(recovery(4, 1, 1), 10.5);
  assert.equal(recovery(4, 1, 4), 10.5);
  assert.equal(recovery(17, 1, 1), 18.625);
  assert.equal(recovery(18, 1, 1), 19.25);
  assert.equal(recovery(19, 1, 1), 19.25);
  assert.equal(recovery(20, 1, 1), 19.25);
  assert.equal(recovery(25, 1, 1), 19.25);
  assert.equal(recovery(26, 1, 1), 18.625);
  assert.equal(recovery(28, 1, 4), 17.375);
  assert.equal(recovery(29, 1, 1), 18);
  assert.equal(recovery(30, 18, 1), 19.75);
  assert.equal(recovery(31, 18, 1), 21);
  assert.equal(recovery(39, 1, 4, NEVER), NEVER);
});

function bruised(level: number, tries: number, deaths = tries) {
  const s = stageWave(level);
  s.checkpoint.tries = tries;
  s.checkpoint.tally.deaths = deaths;
  s.grid.beat = 0.5;
  s.pony.hearts--;
  s.pony.mendAt = 22;
  return s;
}

void test('early retries earn a quarter beat of recovery per pair of real deaths on each landed hoof', () => {
  function good(level: number, tries: number, deaths = tries) {
    const s = bruised(level, tries, deaths);
    marchingSheep(s, 18 * STEP, 1);
    venueTick(s, 'R');
    return s.pony.mendAt;
  }
  assert.equal(good(3, 6), 10);
  assert.equal(good(4, 0, 18), 11);
  assert.equal(good(4, 1, 18), 11);
  assert.equal(good(4, 6, 1), 11);
  assert.equal(good(4, 2), 10.875);
  assert.equal(good(4, 3), 10.875);
  assert.equal(good(9, 4), 13.875);
  assert.equal(good(12, 6), 15.625);
  assert.equal(good(12, 30), 15.625);
  assert.equal(good(13, 6), 16.625);
});

void test('a perfect retry cleave earns one recovery bonus across the whole pack', () => {
  const s = bruised(12, 6);
  startRampage(s, 1);
  for (let i = 0; i < 4; i++) marchingSheep(s, STEP, 1);
  venueTick(s, 'R');
  assert.equal(s.pony.mendAt, 15.125);
});

void test('a retry can finish mending on contact while waiting or missing leaves the wound open', () => {
  function wound(input?: 'L' | 'R') {
    const s = bruised(11, 2);
    s.pony.mendAt = 1.6;
    marchingSheep(s, 0.04, 1);
    if (input) venueTick(s, input);
    else venueTick(s);
    return s.pony.maxHearts - s.pony.hearts;
  }
  assert.equal(wound(), 1);
  assert.equal(wound('L'), 1);
  assert.equal(wound('R'), 0);
});

void test('the first lesson lets a wounded player earn back one heart by connecting, never by whiffing or idling', () => {
  function firstLesson(input?: 'L' | 'R') {
    const s = bruised(1, 0);
    s.pony.mendAt = 6;
    marchingSheep(s, STEP, 1);
    const hits = input ? venueTick(s, input) : venueTick(s);
    return [
      s.pony.maxHearts - s.pony.hearts,
      s.tally.hits,
      hits.filter((e) => e.type === 'heal').length,
    ];
  }
  assert.deepEqual(firstLesson(), [1, 0, 0]);
  assert.deepEqual(firstLesson('L'), [1, 0, 0]);
  assert.deepEqual(firstLesson('R'), [0, 1, 1]);
});
