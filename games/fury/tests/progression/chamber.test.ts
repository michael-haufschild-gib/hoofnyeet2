import assert from 'node:assert/strict';
import test from 'node:test';
import { autoInSight, pickSuper, SUPERS } from '../../src/sim/combat/supers';
import { WAVES } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { REACH, STEP, STRIKE } from '../../src/sim/tuning';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { playFury } from '../support/fury-bot';

function opening(stop: number, count: number) {
  return Array.from({ length: count }, (_, n) => pickSuper(stop + n, 0));
}

void test('AUTO opens with the newest unlock through Evil Eye and never uses a locked weapon', () => {
  for (let stop = 0; stop < SUPERS.length; stop++) {
    const cycle = SUPERS.slice(0, stop + 1)
      .reverse()
      .map(({ id }) => id);
    const casts = Array.from({ length: 2 * cycle.length }, (_, used) =>
      pickSuper(stop, used),
    );
    assert.deepEqual(casts, [...cycle, ...cycle]);
  }
});

void test('each later tour brings the Woodchipper back and spreads all nine openers over nine levels', () => {
  const cycle = [
    'chipper',
    'boot',
    'laser',
    'nuke',
    'ufo',
    'sun',
    'piano',
    'vortex',
    'jaws',
  ];
  for (const stop of [9, 18, 27, 36, 63]) {
    assert.deepEqual(opening(stop, cycle.length), cycle);
    const pair = new Set([pickSuper(stop, 0), pickSuper(stop, 1)]);
    assert.equal(pair.has(pickSuper(stop + 1, 0)), false);
    assert.equal(pair.has(pickSuper(stop + 1, 1)), false);
    assert.deepEqual(
      [pickSuper(stop, 1), pickSuper(stop, 9)],
      ['laser', 'chipper'],
    );
  }
});

function armed() {
  const s = chargedWave();
  s.stop = 9;
  s.meter.weapon = 'piano';
  s.meter.armed = true;
  s.meter.meter = 1;
  return s;
}

void test('a tap buffered behind a locked leg outlives the boss and keeps Piano Rain through the next intro', () => {
  const s = armed();
  s.phase = 'boss';
  s.pony.locks[1] = 3 * STEP;
  playButtons(s, 'R');
  assert.equal(s.phase, 'clear');
  assert.equal(s.pony.queued[1]?.bided, false);
  playButtons(s);
  const released = playButtons(s);
  assert.equal(
    released.some((e) => e.type === 'super'),
    false,
  );
  assert.equal(s.pony.queued[1], null);
  assert.equal(s.meter.armed, true);
  assert.equal(s.tally.whiffs, 0);
  playFury(s, (state) => state.phase === 'intro', 6);
  assert.equal(s.step, 631);
  assert.equal(s.stop, 10);
  assert.equal(s.meter.weapon, 'piano');
  assert.equal(s.meter.meter, 1);
  assert.equal(playButtons(s, 'L').find((e) => e.type === 'kick')?.side, -1);
  playFury(s, (state) => state.phase === 'wave' && autoInSight(state, -1), 8);
  const fired = playButtons(s, 'L');
  assert.equal(fired.find((e) => e.type === 'super')?.weapon, 'piano');
  assert.equal(s.meter.armed, false);
  assert.equal(s.meter.weapon, 'nuke');
});

void test('a left tap held by Spare Eyes lands its kick and leaves AUTO earned by the next right tap alone', () => {
  const s = createFury({ seed: 11, perks: ['eyes'] });
  s.phase = 'wave';
  s.meter.meter = 0.999;
  marchingSheep(s, 0.32, -1);
  marchingSheep(s, 0, 1);
  playButtons(s, 'L');
  assert.equal(s.pony.queued[-1]?.bided, true);
  const right = playButtons(s, 'R');
  assert.equal(right.find((e) => e.type === 'armed')?.weapon, s.meter.weapon);
  for (let i = 0; i < 17; i++) playButtons(s);
  const left = playButtons(s);
  assert.equal(s.step, 20);
  assert.equal(left.find((e) => e.type === 'kick')?.side, -1);
  assert.equal(s.tally.kills, 2);
  assert.equal(s.meter.armed, true);
  assert.equal(s.meter.used, 0);
});

void test('Spare Eyes holds a walker until its first reachable tick after travel and Continue', () => {
  // Level 165, seed 11. A hold issued on step 1014 must not last an extra tick
  // when the previous stops put 162291 steps on the same clock.
  for (const offset of [0, 162291]) {
    for (const gap of [0.5, 1.5]) {
      const s = createFury({ seed: 11, perks: ['eyes'] });
      s.phase = 'wave';
      s.levelStep = offset;
      s.step = offset + 1013;
      s.time = s.step * STEP;
      s.since = offset * STEP;
      const enter = (s.step + 1 + gap) * STEP;
      const walker = marchingSheep(s, enter + (REACH - STRIKE) / 200, 1);
      playButtons(s, 'R');
      if (gap > 1) playButtons(s);
      assert.equal(s.pony.queued[1]?.bided, true);
      assert.equal(s.tally.hits, 0);
      const due = playButtons(s);
      assert.equal(
        due.find((e) => e.type === 'hit')?.uid,
        walker.uid,
        'offset ' + offset + ' gap ' + gap,
      );
      assert.equal(s.pony.queued[1], null);
      assert.equal(s.tally.hits, 1);
    }
  }
});

void test('a fast second tap on a locked leg can fire the AUTO weapon it saw on that press', () => {
  const s = armed();
  s.pony.locks[1] = 3 * STEP;
  marchingSheep(s, 0.3, 1);
  playButtons(s, 'R');
  playButtons(s);
  const fire = playButtons(s);
  assert.equal(fire.find((e) => e.type === 'super')?.weapon, 'piano');
  assert.equal(s.meter.used, 1);
});

void test('a queued tap from the lull keeps its turn without firing on a new wave or boss', () => {
  for (const wave of [1, WAVES]) {
    const s = armed();
    s.phase = 'lull';
    s.wave = wave;
    s.step = 47;
    s.time = 47 * STEP;
    s.pony.locks[-1] = 49 * STEP;
    playButtons(s, 'L');
    assert.equal(s.phase, wave === WAVES ? 'boss' : 'wave');
    assert.equal(s.pony.aim, -1);
    assert.equal(s.pony.locks[-1], 49 * STEP);
    if (wave !== WAVES) {
      marchingSheep(s, s.time + 1, -1);
      marchingSheep(s, s.time + 1, 1);
    }
    const arrived = playButtons(s);
    assert.equal(
      arrived.some((event) => event.type === 'super'),
      false,
    );
    assert.equal(s.meter.armed, true);
    assert.equal(s.pony.queued[-1], null);
    const fresh = playButtons(s, 'R');
    assert.equal(fresh.find((e) => e.type === 'super')?.side, 1);
  }
});

void test('the final bank gets a normal juggle without emptying the AUTO meter on a harmless target', () => {
  const s = armed();
  const pig = marchingSheep(s, 0, -1);
  pig.kind = 'pinata';
  pig.actor = 'piggy';
  pig.flips = 5;
  const out = playButtons(s, 'L');
  assert.equal(out.find((e) => e.type === 'flip')?.uid, pig.uid);
  assert.equal(s.tally.coins, 3);
  assert.equal(s.meter.armed, true);
  assert.equal(s.meter.used, 0);
  assert.equal(s.meter.sweep.until, 0);
});

void test('simultaneous left and right kicks give Spare Eyes the same early catch in either order', () => {
  for (const pair of [
    ['L', 'R'],
    ['R', 'L'],
  ] as const) {
    for (const side of [-1, 1] as const) {
      const s = createFury({ seed: 11, perks: ['eyes'] });
      s.phase = 'wave';
      const early = marchingSheep(s, 0.32, side);
      const due = marchingSheep(s, 0, side === 1 ? -1 : 1);
      const now = playButtons(s, ...pair);
      assert.equal(s.pony.aim, pair[1] === 'R' ? 1 : -1);
      assert.equal(now.find((e) => e.type === 'hit')?.uid, due.uid);
      assert.equal(s.pony.queued[side]?.bided, true);
      assert.equal(s.tally.whiffs, 0);
      while (s.step < 19) playButtons(s);
      assert.equal(s.tally.hits, 1);
      const later = playButtons(s);
      assert.equal(later.find((e) => e.type === 'hit')?.uid, early.uid);
      assert.equal(s.pony.queued[side], null);
      assert.equal(s.tally.hits, 2);
    }
  }
});

void test('a previous tick still puts Spare Eyes into recovery when the other leg just connected', () => {
  const s = createFury({ seed: 11, perks: ['eyes'] });
  s.phase = 'wave';
  marchingSheep(s, 0.32, -1);
  marchingSheep(s, 0, 1);
  playButtons(s, 'R');
  playButtons(s, 'L');
  assert.equal(s.pony.queued[-1], null);
  assert.equal(s.tally.hits, 1);
  assert.equal(s.tally.whiffs, 1);
});

void test('Spare Eyes catches again after 36 ticks but still charges a whiff at 35 on either clock', () => {
  for (const offset of [0, 162291]) {
    for (const gap of [35, 36, 37]) {
      const s = createFury({ seed: 11, perks: ['eyes'] });
      s.phase = 'wave';
      s.levelStep = offset;
      s.step = offset;
      s.since = offset * STEP;
      s.time = s.since;
      marchingSheep(s, s.time + STEP, -1);
      marchingSheep(s, s.time + 0.6, 1);
      playButtons(s, 'L');
      for (let tick = 1; tick < gap; tick++) playButtons(s);
      playButtons(s, 'R');
      for (let tick = 0; tick < 72; tick++) playButtons(s);
      assert.deepEqual(
        [s.tally.hits, s.tally.whiffs, s.tally.hurts],
        gap < 36 ? [1, 1, 1] : [2, 0, 0],
        'offset ' + offset + ' gap ' + gap,
      );
    }
  }
});

/** A walker is just within Spare Eyes' patience. A fast dive cuts in front for ticks 3 through 39. */
function interceptedLeg(side: -1 | 1) {
  const s = createFury({ seed: 11, perks: ['eyes'] });
  s.phase = 'wave';
  marchingSheep(s, 0.487, side);
  const bird = marchingSheep(s, 0.055, side);
  bird.path = { type: 'swoop' };
  bird.kind = 'flyer';
  bird.actor = 'airliner';
  bird.v = 840;
  const key = side === 1 ? 'R' : 'L';
  playButtons(s, key);
  assert.equal(s.pony.queued[side]?.bided, true);
  return { s, bird, key } as const;
}

void test('a second tap during Spare Eyes can catch the diving flyer on all 37 reachable ticks on either side', () => {
  for (const side of [-1, 1] as const) {
    for (let at = 3; at <= 39; at++) {
      const { s, bird, key } = interceptedLeg(side);
      while (s.step < at - 1) playButtons(s);
      const now = playButtons(s, key);
      assert.equal(
        now.find((e) => e.type === 'hit')?.uid,
        bird.uid,
        'tick ' + at,
      );
      assert.equal(s.pony.queued[side], null);
      if (at === 16) assert.equal(s.pony.lastKick.grade, 'perfect');
      while (s.step <= 40) playButtons(s);
      assert.equal(s.tally.hits, 1);
      assert.equal(s.tally.hurts, 0);
      assert.equal(s.tally.whiffs, 0);
    }
  }
});

void test('a repeated press before the dive is in reach keeps the original hold until the walker arrives', () => {
  const { s, key, bird } = interceptedLeg(-1);
  const until = s.pony.locks[-1];
  playButtons(s, key);
  assert.equal(s.pony.locks[-1], until);
  assert.equal(s.pony.queued[-1]?.bided, true);
  while (s.step < 38) playButtons(s);
  assert.equal(playButtons(s).find((e) => e.type === 'hurt')?.uid, bird.uid);
  const release = playButtons(s, key);
  assert.equal(release.filter((e) => e.type === 'kick').length, 1);
  assert.equal(s.pony.queued[-1]?.bided, false);
});

void test('an early catch with Spare Eyes protects the AUTO earned during the hold on the other leg', () => {
  const { s, bird } = interceptedLeg(1);
  s.meter.meter = 0.999;
  marchingSheep(s, 0, -1);
  playButtons(s, 'L');
  assert.equal(s.meter.armed, true);
  const swing = playButtons(s, 'R');
  assert.equal(swing.find((e) => e.type === 'hit')?.uid, bird.uid);
  assert.equal(s.meter.armed, true);
  assert.equal(s.meter.used, 0);
  assert.equal(s.pony.queued[1], null);
});

void test('a bank or a VIP inside a held leg never steals the early kick from the walking target', () => {
  for (const kind of ['vip', 'pinata'] as const) {
    const { s, bird, key } = interceptedLeg(1);
    bird.kind = kind;
    while (s.step < 15) playButtons(s);
    const events = playButtons(s, key);
    assert.equal(
      events.some((e) => e.type === 'kick'),
      false,
    );
    assert.equal(s.pony.queued[1]?.bided, true);
    assert.equal(s.tally.hits, 0);
  }
});
