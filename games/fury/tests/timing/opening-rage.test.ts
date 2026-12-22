import assert from 'node:assert/strict';
import test from 'node:test';
import { rampage, startRampage } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { revealSeconds } from '../../src/sim/types/career';
import { specialCost } from '../../src/sim/types/special';
import { RAMPAGE_TIME, STEP } from '../../src/sim/tuning';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { marchingSheep, playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { standStill, stepOnce } from '../support/fury-bot';

function carried(stop: number, ticks = 84) {
  const seed = 37442017;
  const paid = ticks ? { rampage: { ticks, stretch: 0 } } : { rage: 1 };
  const resume = { ...createFury({ seed }).checkpoint, stop, ...paid };
  return createFury({ seed, resume });
}

function left(s: FuryState) {
  return Math.round((s.meter.until - s.time) / STEP);
}

function cues(events: FuryEvent[]) {
  return events.filter((e) => e.type === 'rampage').map((e) => e.on);
}

void test('a level eight opening with 84 ticks waits through the entrance and releases them once even into empty air', () => {
  for (const delay of [0, 120]) {
    const s = carried(7);
    const events = playButtons(s, 'R');
    while (s.phase === 'intro') events.push(...stepOnce(s));
    assert.equal(s.phase, 'wave');
    for (let i = 0; i < delay; i++) events.push(...stepOnce(s));
    events.push(...playButtons(s, 'cancel', 'sUp', 'S', 'P'));
    assert.deepEqual(cues(events), []);
    assert.equal(left(s), 84);
    assert.equal(rampage(s), false);
    const start = playButtons(s, 'L');
    assert.ok(start.some((e) => e.type === 'kick' && e.side === -1));
    assert.equal(s.tally.hits, 0);
    assert.deepEqual(cues(start), []);
    assert.equal(left(s), 84);
    assert.equal(rampage(s), true);
    assert.deepEqual(cues(playButtons(s, 'R')), []);
    for (let i = 1; i < 83; i++) stepOnce(s);
    assert.equal(left(s), 1);
    assert.deepEqual(cues(stepOnce(s)), [false]);
    assert.equal(s.meter.until, 0);
  }
});

void test('a carried second stays banked when an attacker bites an idle Buttercup', () => {
  const s = carried(7, 120);
  s.phase = 'wave';
  marchingSheep(s, s.time - 0.3, -1);
  const hurt = stepOnce(s);
  assert.equal(
    hurt.some((e) => e.type === 'hurt'),
    true,
  );
  assert.equal(s.pony.hearts, s.pony.maxHearts - 1);
  assert.equal(left(s), 120);
  assert.deepEqual(cues(hurt), []);
});

void test('a full knockout bank lights once on a missed kick, unlocked POWER, paired down or ready SPECIAL', () => {
  for (const press of [
    'L',
    'R',
    'P',
    { key: 'P', held: 'S' },
    'sDown',
  ] as const) {
    const s = carried(19, 0);
    const intro = standStill(s, 0.8);
    assert.equal(s.phase, 'wave');
    assert.deepEqual(cues(intro), []);
    assert.deepEqual(cues(playButtons(s, 'sDown', 'sUp', 'cancel')), []);
    assert.equal(s.meter.rage, 1);
    if (press === 'sDown') s.tally.hits = specialCost(s.stop);
    const first = playButtons(s, press);
    assert.deepEqual(cues(first), [true]);
    assert.equal(s.meter.rage, 0);
    assert.equal(left(s), RAMPAGE_TIME / STEP);
    assert.deepEqual(cues(playButtons(s, 'R', 'P')), []);
    assert.equal(left(s), 959);
  }
});

function lastLeg(stop: number, paired: boolean) {
  const { s, host } = bossBout(stop);
  if (!paired) s.enemies = [host];
  host.hp = 1;
  host.ammo = 0;
  host.count = 1;
  host.v = 400;
  host.at = s.time;
  host.path = { type: 'lunge', d: 250, span: 0.45 };
  host.next = s.time + 10;
  s.meter.rage = 0.9999;
  const events = playButtons(s, host.side === 1 ? 'R' : 'L');
  assert.ok(
    events.some(
      (e) => e.type === 'kill' && e.uid === host.uid && e.cause === 'kick',
    ),
  );
  return { s, events };
}

void test('a last direct boss kick keeps its eight seconds through the pick and the next level reveal, then a whiff starts it', () => {
  const { s, events } = lastLeg(10, false);
  assert.equal(s.phase, 'clear');
  events.push(...standStill(s, s.time + 6));
  events.push(...playButtons(s, { pick: 0 }));
  events.push(...standStill(s, s.time + 2.6));
  assert.deepEqual(cues(events), []);
  assert.equal(s.phase, 'wave');
  assert.equal(s.checkpoint.rage, 1);
  const cold = createFury({ seed: s.seed, resume: s.checkpoint });
  standStill(cold, 0.8);
  for (const run of [s, cold]) {
    assert.deepEqual(cues(playButtons(run, 'R')), [true]);
    assert.equal(left(run), 960);
    assert.equal(run.meter.rage, 0);
  }
});

void test('a direct kick that leaves the partner alive lights Rampage in the current boss fight', () => {
  const { s, events } = lastLeg(10, true);
  assert.equal(s.phase, 'boss');
  assert.equal(s.enemies.filter((e) => e.kind === 'boss').length, 1);
  assert.deepEqual(cues(events), [true]);
  assert.equal(left(s), 960);
});

void test('a sheep bowling through a bomber on the final boss banks the chain charge without an ignition cue', () => {
  const { s, host } = bossBout(10);
  s.enemies = [host];
  host.hp = 1;
  host.next = s.time + 10;
  host.count = 1;
  host.ammo = 0;
  host.path = { type: 'hold', d: 248 };
  s.meter.rage = 0.995;
  marchingSheep(s, s.time + 0.025, host.side);
  const bomb = marchingSheep(s, s.time + 0.757, host.side);
  bomb.kind = 'bomber';
  const events = playButtons(s, host.side === 1 ? 'R' : 'L');
  assert.equal(s.phase, 'boss');
  assert.ok(s.meter.rage < 1);
  events.push(...standStill(s, s.time + 0.4));
  assert.ok(
    events.some(
      (e) => e.type === 'bowled' && e.uid === bomb.uid && e.chain === 2,
    ),
  );
  assert.ok(
    events.some(
      (e) => e.type === 'kill' && e.uid === host.uid && e.cause === 'blast',
    ),
  );
  assert.equal(s.phase, 'clear');
  assert.deepEqual(cues(events), []);
  assert.equal(s.meter.rage, 1);
});

void test('an early left hoof up to the reveal tick preserves a carried ten-hit combo and all 242 ticks', () => {
  const stop = 17;
  const reveal = Math.round(revealSeconds(stop) / STEP);
  for (const tap of [2, reveal]) {
    const s = carried(stop, 242);
    s.tally.combo = 10;
    s.tally.bestCombo = 10;
    s.tape.push(1);
    while (s.step < tap - 1) stepOnce(s);
    assert.equal(s.phase, 'intro');
    const events = playButtons(s, 'L');
    assert.equal(
      events.some((e) => e.type === 'broken'),
      false,
    );
    assert.ok(events.some((e) => e.type === 'kick' && e.side === -1));
    assert.equal(s.tally.whiffs, 0);
    assert.equal(s.tally.combo, 10);
    assert.deepEqual(s.tape, [1]);
    assert.equal(left(s), 242);
    while (s.phase === 'intro') stepOnce(s);
    assert.equal(rampage(s), false);
    assert.deepEqual(cues(playButtons(s, 'R')), []);
    assert.equal(left(s), 242);
    assert.equal(rampage(s), true);
  }
});

function lastReturn() {
  const { s, host } = bossBout(1);
  const shot = bossLaunch(s, host);
  host.hp = 1;
  for (let i = 0; i < 180 && shot.d > 98; i++) stepOnce(s);
  const button = shot.side === 1 ? 'R' : 'L';
  return { s, win: () => playButtons(s, button) };
}

void test('a knockout Perfect saves every Rampage second through a long pick until a missed kick', () => {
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
  const hits = s.tally.hits;
  const first = playButtons(s, 'R');
  assert.equal(s.tally.hits, hits);
  assert.deepEqual(
    first.filter((e) => e.type === 'rampage'),
    [{ type: 'rampage', on: true }],
  );
  assert.equal(s.meter.rage, 0);
  assert.equal(Math.round((s.meter.until - s.time) / STEP), 960);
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
