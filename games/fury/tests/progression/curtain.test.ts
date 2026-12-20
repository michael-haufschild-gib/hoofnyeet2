import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { bankFuryRun, holdsFuryCheckpoint } from '../../src/progress';
import { defaultFurySave, FURY_SAVE, type FurySave } from '../../src/save/save';
import { checkpointOf } from '../../src/sim/fresh';
import { wound } from '../../src/sim/combat/blast';
import { modsFor } from '../../src/sim/gear/perks';
import { CONTACT, STEP } from '../../src/sim/tuning';
import { marchingSheep, playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { startRampage } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { playFury, standStill, stepOnce } from '../support/fury-bot';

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

void test('a running Rampage with three seconds left expires once during the verdict without banking a second turn', () => {
  const { s, win } = lastReturn();
  startRampage(s, 3);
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

function reload(save: FurySave) {
  const text = encodeSave(FURY_SAVE, save);
  return decodeSave(FURY_SAVE, () => text).value;
}

void test('Continue after ten clean kicks keeps the live Jackhammer on the next right kick without spending the checkpoint', () => {
  const live = createFury({ seed: 11 });
  // One missed early sheep keeps the first Rampage from cashing the last trick.
  playFury(live, (s) => s.tally.hits === 1);
  standStill(live, 7.5);
  playFury(live, (s) => s.phase === 'travel');
  assert.equal(live.tally.combo, 10);
  assert.deepEqual(live.tape, [-1, 1, 1]);
  const saved = reload(bankFuryRun(defaultFurySave(), live, null, false));
  playFury(live, (s) => s.phase === 'intro');
  const cold = createFury({ seed: 11, resume: saved.run });
  assert.equal(live.tally.combo, 10);
  assert.equal(cold.tally.combo, 10);
  assert.deepEqual(cold.tape, [-1, 1, 1]);
  assert.deepEqual(cold.checkpoint, live.checkpoint);
  for (const s of [live, cold]) {
    marchingSheep(s, s.time + 0.035, 1);
    assert.deepEqual(
      playButtons(s, 'R').filter((ev) => ev.type === 'trick'),
      [{ type: 'trick', id: 'jackhammer', side: 1 }],
    );
    assert.equal(s.tally.combo, 11);
    assert.equal(s.tally.score, 25750);
    assert.deepEqual(s.tape, []);
    assert.equal(holdsFuryCheckpoint(saved.run, s.checkpoint), true);
    assert.deepEqual(s.checkpoint.tape, [-1, 1, 1]);
  }
  standStill(cold);
  assert.equal(cold.phase, 'dead');
  const loss = reload(bankFuryRun(saved, cold, null, true));
  assert.equal(loss.run?.tries, 1);
  assert.equal(loss.run?.tally.combo, 0);
  assert.equal(loss.run?.tally.bestCombo, 10);
  assert.equal(loss.run?.tape, undefined);
  assert.equal(loss.run?.rage, undefined);
});

function travelWithHoney(wait: number, spent = 0) {
  const { s, host } = bossBout(1, 11, 162291, ['honey']);
  const shot = bossLaunch(s, host);
  host.hp = 1;
  for (let i = 0; i < 180 && shot.d > 98; i++) stepOnce(s);
  startRampage(s, 9 - spent * STEP);
  marchingSheep(s, s.time + 0.035, shot.side);
  playButtons(s, shot.side === 1 ? 'R' : 'L');
  assert.equal(s.phase, 'clear');
  for (let i = 0; i < 414 + wait; i++) stepOnce(s);
  assert.equal(s.phase, 'pick');
  playButtons(s, { pick: 0 });
  assert.equal(s.phase, 'travel');
  return s;
}

function bankTravel(s: ReturnType<typeof travelWithHoney>) {
  return reload(
    bankFuryRun({ ...defaultFurySave(), run: s.checkpoint }, s, null, false),
  );
}

void test('a running Rampage spends only verdict and road ticks between fights with no second cue or free Honey', () => {
  for (const [wait, spent, ticks] of [
    [0, 0, 569],
    [568, 0, 569],
    [569, 0, 569],
    [1440, 0, 569],
    [2400, 0, 569],
    [1440, 568, 1],
    [1440, 569, 0],
    [1440, 570, 0],
  ] as const) {
    const live = travelWithHoney(wait, spent);
    const saved = bankTravel(live);
    assert.equal(saved.run?.rampage?.ticks ?? 0, ticks);
    for (let i = 1; i < 216; i++) {
      if (i === 215) assert.deepEqual(checkpointOf(live, 'next'), saved.run);
      stepOnce(live);
    }
    assert.equal(live.phase, 'intro');
    const cold = createFury({ seed: 11, resume: saved.run });
    assert.deepEqual(live.checkpoint, cold.checkpoint);
    assert.equal(cold.meter.until, ticks * STEP);
    assert.equal(cold.meter.rage, 0);
    assert.equal(cold.meter.stretch, ticks ? 1 : 0);
    assert.equal(cold.meter.passenger, ticks ? 'sheep' : undefined);
    for (const s of [live, cold]) {
      const events = [];
      for (let i = 0; i < Math.max(ticks, 1); i++) events.push(...stepOnce(s));
      assert.deepEqual(
        events.filter((e) => e.type === 'rampage'),
        ticks ? [{ type: 'rampage', on: false }] : [],
      );
      assert.equal(s.meter.until, 0);
    }
  }
});

void test('death after a loaded Rampage strips its entire opening on immediate Again and later Continue', () => {
  const paid = bankTravel(travelWithHoney(0));
  const run = createFury({ seed: 11, resume: paid.run });
  assert.equal(run.meter.passenger, 'sheep');
  standStill(run);
  assert.equal(run.phase, 'dead');
  const loss = reload(bankFuryRun(paid, run, null, true));
  assert.equal(loss.run?.tries, 1);
  assert.equal(loss.run?.rampage, undefined);
  const again = createFury({
    seed: 11,
    resume: run.checkpoint,
    retry: 'death',
  });
  const cold = createFury({ seed: 11, resume: loss.run });
  assert.deepEqual(again.checkpoint, cold.checkpoint);
  assert.equal(again.tally.combo, 0);
  assert.equal(again.meter.until, 0);
  assert.equal(again.meter.passenger, undefined);
  assert.equal(again.meter.stretch, 0);
  assert.equal(again.meter.rage, 0);
  assert.equal(holdsFuryCheckpoint(loss.run, again.checkpoint), true);
  assert.equal(bankFuryRun(loss, run, null, true), loss);
});
