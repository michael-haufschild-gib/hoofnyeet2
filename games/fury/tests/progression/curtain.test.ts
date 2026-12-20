import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import { modsFor } from '../../src/sim/gear/perks';
import { CONTACT, STEP } from '../../src/sim/tuning';
import { marchingSheep, playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { startRampage } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { standStill, stepOnce } from '../support/fury-bot';

function lastBoss() {
  const { s, host } = bossBout(1);
  bossLaunch(s, host);
  wound(s, host, host.hp, 'kick', 'perfect');
  s.tally.combo = 41;
  s.tally.hits = 45;
  s.meter.rage = 0.842;
  s.tape.push(1, -1, 1);
  return s;
}

void test('three extra victory kicks at 50, 225 and 400 ms carry the same 41 chain and rage into the next checkpoint', () => {
  const reference = lastBoss();
  const s = lastBoss();
  stepOnce(s);
  stepOnce(reference);
  assert.equal(s.phase, 'clear');
  const sides = [];
  for (let tick = 1; tick <= 414; tick++) {
    stepOnce(reference);
    const press = tick === 6 || tick === 48 ? 'R' : tick === 27 ? 'L' : null;
    const events = press ? playButtons(s, press, 'S') : stepOnce(s);
    for (const ev of events) {
      if (ev.type === 'kick') sides.push(ev.side);
      assert.notEqual(ev.type, 'broken');
    }
  }
  assert.deepEqual(sides, [1, -1, 1]);
  assert.equal(s.tally.combo, 41);
  assert.equal(s.meter.rage, 0.842);
  assert.deepEqual(s.tape, reference.tape);
  assert.deepEqual(s.offer, reference.offer);
  assert.equal(s.phase, 'pick');
  for (const run of [s, reference]) {
    playButtons(run, { pick: 0 });
    for (let i = 0; i < 300 && run.phase === 'travel'; i++) stepOnce(run);
    assert.equal(run.stop, 2);
  }
  assert.deepEqual(s.checkpoint, reference.checkpoint);
});

void test('a buffered tap released across the winning tick keeps Bean Propulsion ready and cannot break the combo', () => {
  const s = lastBoss();
  s.mods = modsFor(['beans']);
  const beans = s.pony.beansAt;
  s.pony.locks[1] = s.time + 3 * STEP;
  playButtons(s, 'R');
  assert.equal(s.phase, 'clear');
  assert.equal(s.pony.queued[1]?.bided, false);
  stepOnce(s);
  const events = stepOnce(s);
  assert.equal(
    events.some((ev) => ev.type === 'beans'),
    false,
  );
  const tap = events.find((ev) => ev.type === 'kick');
  assert.equal(tap?.side, 1);
  assert.equal(tap.grade, 'good');
  assert.equal(s.pony.beansAt, beans);
  assert.equal(s.pony.queued[1], null);
  assert.equal(s.tally.combo, 41);
});

void test('a second tap on the winning tick leaves the completed fight alone even before the clear event', () => {
  const s = lastBoss();
  const whiffs = s.tally.whiffs;
  const events = playButtons(s, 'L');
  assert.equal(s.phase, 'clear');
  assert.equal(s.tally.whiffs, whiffs);
  assert.equal(s.tally.combo, 41);
  assert.equal(
    events.some((ev) => ev.type === 'broken'),
    false,
  );
});

void test('a surviving escort on the winning tick cannot turn a second hoof into a graded hit after the boss', () => {
  const s = lastBoss();
  const sheep = marchingSheep(s, s.time + 0.11, 1);
  const events = playButtons(s, 'R');
  assert.equal(s.phase, 'clear');
  assert.equal(
    events.some((ev) => ev.type === 'hit' && ev.uid === sheep.uid),
    false,
  );
  assert.equal(s.tally.hits, 45);
  assert.equal(s.tally.combo, 41);
  assert.equal(s.enemies.length, 0);
});

void test('an escort already within biting distance cannot take a heart, a helmet or the win after a knockout', () => {
  for (const helmet of [false, true]) {
    const s = lastBoss();
    const escort = marchingSheep(s, s.time - 0.4, 1);
    assert.ok(escort.d <= CONTACT);
    s.pony.hearts = 1;
    s.pony.helmet = helmet;
    s.pony.mendAt = s.time + 10;
    const events = playButtons(s, 'R');
    assert.equal(s.phase, 'clear');
    assert.equal(s.pony.hearts, 1);
    assert.equal(s.pony.helmet, helmet);
    assert.equal(
      events.some((ev) => ev.type === 'hurt' || ev.type === 'block'),
      false,
    );
  }
});

void test('a bomber that explodes on contact and finishes the boss cannot kill Buttercup after that hit', () => {
  const { s, host } = bossBout(1);
  bossLaunch(s, host);
  host.path = { type: 'hold', d: 141 };
  host.hp = 1;
  const bomber = marchingSheep(s, s.time - 0.4, host.side);
  bomber.kind = 'bomber';
  s.pony.hearts = 1;
  s.pony.mendAt = s.time + 10;
  const events = stepOnce(s);
  assert.equal(
    events.some((ev) => ev.type === 'kill' && ev.uid === host.uid),
    true,
  );
  assert.equal(s.phase, 'clear');
  assert.equal(s.pony.hearts, 1);
});

void test('a lethal hit waiting in a loaded barrel still leaves Buttercup able to defend herself', () => {
  const { s, host } = bossBout(1);
  wound(s, host, host.hp, 'super', 'perfect');
  assert.equal(host.intercepted?.damage, host.hp);
  const shot = marchingSheep(s, s.time, -1);
  shot.kind = 'shot';
  shot.owner = host.uid;
  const events = playButtons(s, 'L');
  assert.equal(
    events.some((ev) => ev.type === 'hit' && ev.uid === shot.uid),
    true,
  );
  assert.equal(s.phase, 'boss');
  assert.equal(s.pony.hearts, 3);
});

function lastReturn() {
  const { s, host } = bossBout(1);
  const shot = bossLaunch(s, host);
  host.hp = 1;
  for (let i = 0; i < 180 && shot.d > 98; i++) stepOnce(s);
  const button = shot.side === 1 ? 'R' : 'L';
  return { s, win: () => playButtons(s, button) };
}

void test('a knockout Perfect saves every Rampage second through a long pick without pausing recovery', () => {
  const { s, win } = lastReturn();
  s.meter.rage = 0.999;
  s.pony.hearts -= 1;
  s.pony.mendAt = s.time + 20;
  const closing = win();
  assert.equal(s.phase, 'clear');
  assert.equal(closing.filter((e) => e.type === 'rampage').length, 0);
  assert.equal(s.meter.rage, 1);
  assert.equal(s.meter.until, 0);
  const breakTime = standStill(s, s.time + 38);
  assert.equal(s.phase, 'pick');
  assert.equal(breakTime.filter((e) => e.type === 'heal').length, 1);
  assert.equal(s.pony.hearts, s.pony.maxHearts);
  assert.equal(s.meter.rage, 1);
  playButtons(s, { pick: 0 });
  assert.equal(s.phase, 'travel');
  const opening = standStill(s, s.time + 3.1);
  assert.deepEqual(
    opening.filter((e) => e.type === 'rampage'),
    [],
  );
  assert.equal(s.phase, 'wave');
  assert.equal(s.checkpoint.rage, 1);
  assert.equal(s.meter.rage, 1);
  assert.equal(s.meter.until, 0);
  marchingSheep(s, s.time + 0.035, 1);
  const first = playButtons(s, 'R');
  assert.deepEqual(
    first.filter((e) => e.type === 'rampage'),
    [{ type: 'rampage', on: true }],
  );
  assert.equal(s.meter.rage, 0);
  assert.equal(Math.round((s.meter.until - s.time) / STEP), 1080);
});

void test('a Rampage already running before the final hit finishes once without banking a second turn', () => {
  const { s, win } = lastReturn();
  startRampage(s, 9);
  const until = s.meter.until;
  win();
  assert.equal(s.phase, 'clear');
  assert.equal(s.meter.until, until);
  assert.equal(s.meter.rage, 0);
  const events = standStill(s, s.time + 12);
  assert.deepEqual(
    events.filter((e) => e.type === 'rampage'),
    [{ type: 'rampage', on: false }],
  );
  assert.equal(s.meter.rage, 0);
  assert.equal(s.meter.until, 0);
});

void test('a full bank with Wedding Crasher ignores a whiff and starts one unextended Disco Rampage on contact', () => {
  const s = createFury({ seed: 11, perks: ['vows', 'disco', 'honey'] });
  s.meter.rage = 1;
  const opening = standStill(s, 1.2);
  assert.equal(s.phase, 'wave');
  assert.equal(s.meter.until, 0);
  assert.equal(s.meter.rage, 1);
  assert.deepEqual(
    opening.filter((e) => e.type === 'rampage' || e.type === 'proc'),
    [],
  );
  playButtons(s, 'L');
  assert.equal(s.tally.whiffs, 1);
  standStill(s, 1.85);
  assert.equal(s.meter.until, 0);
  assert.equal(s.meter.rage, 1);
  marchingSheep(s, s.time + 0.035, 1);
  playButtons(s, 'R');
  assert.equal(s.meter.rage, 0);
  assert.equal(s.meter.until - s.time, 13.5);
  assert.equal(s.meter.stretch, 0);
});
