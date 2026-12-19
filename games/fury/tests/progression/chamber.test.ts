import assert from 'node:assert/strict';
import test from 'node:test';
import { pickSuper, SUPERS } from '../../src/sim/combat/supers';
import { STEP } from '../../src/sim/tuning';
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
  playFury(s, (state) => state.phase === 'intro', 5);
  assert.equal(s.stop, 10);
  assert.equal(s.meter.weapon, 'piano');
  assert.equal(s.meter.meter, 1);
  assert.equal(playButtons(s, 'L').find((e) => e.type === 'kick')?.side, -1);
  playFury(s, (state) => state.phase === 'wave', 7);
  const fired = playButtons(s, 'L');
  assert.equal(fired.find((e) => e.type === 'super')?.weapon, 'piano');
  assert.equal(s.meter.armed, false);
  assert.equal(s.meter.weapon, 'nuke');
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
