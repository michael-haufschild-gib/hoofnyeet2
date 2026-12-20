import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { defaultFurySave, FURY_SAVE } from '../../src/save/save';
import {
  nextSpecial,
  specialCharge,
  specialReady,
} from '../../src/sim/combat/charge';
import { checkpointOf } from '../../src/sim/fresh';
import { createFury } from '../../src/sim/sim';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';

function costAfterPayment(extra = 0) {
  const s = chargedWave(1);
  s.stop = 29;
  s.tally.lastSpecial = { atHit: 20, uses: 1 };
  s.tally.hits = 20 + extra;
  marchingSheep(s, 60, -1);
  return s;
}

void test('a paid quake leaves nineteen fresh kicks unspent even after a long wait and the next kick pays on that same tick', () => {
  const s = chargedWave();
  s.stop = 29;
  s.tally.hits = 20;
  marchingSheep(s, 60, -1);
  marchingSheep(s, 0, 1);
  playButtons(s, 'S');
  assert.deepEqual(s.tally.lastSpecial, { atHit: 20, uses: 1 });
  for (let i = 1; i <= 19; i++) {
    for (let t = 0; t < 31; t++) playButtons(s);
    marchingSheep(s, s.time, 1);
    playButtons(s, 'R', 'S');
    assert.equal(specialCharge(s), i);
    assert.equal(specialReady(s), false);
  }
  for (let i = 0; i < 3960; i++) {
    const events = playButtons(s, 'S', 'S');
    assert.equal(
      events.find((e) => e.type === 'special'),
      undefined,
    );
  }
  assert.equal(specialCharge(s), 19);
  // The nineteenth kick also loaded AUTO, which would intercept the next target.
  s.meter.armed = false;
  marchingSheep(s, s.time, 1);
  const events = playButtons(s, 'R', 'S', 'S');
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'special' ? [e.stage] : [])),
    ['ready', 'fire'],
  );
});

void test('both a normal and a perfect twentieth hit spend immediately while a miss keeps nineteen quarters', () => {
  for (const [at, grade] of [
    [0, 'perfect'],
    [0.14, 'good'],
    [0.5, 'whiff'],
  ] as const) {
    const s = costAfterPayment(19);
    marchingSheep(s, at, -1);
    const events = playButtons(s, 'S', 'L', 'S', 'S');
    assert.equal(s.pony.lastKick.grade, grade);
    assert.equal(s.tally.hits, grade === 'whiff' ? 39 : 40);
    assert.deepEqual(
      events.flatMap((e) => (e.type === 'special' ? [e.stage] : [])),
      grade === 'whiff' ? [] : ['ready', 'fire'],
    );
  }
});

void test('a fresh full bank can fire again on the first free tick with no delay after a paid strike', () => {
  const s = chargedWave();
  marchingSheep(s, 60, -1);
  marchingSheep(s, 0, 1);
  playButtons(s, 'S');
  s.tally.hits += 5;
  for (let i = 0; i < 300 && s.meter.special; i++) playButtons(s);
  assert.equal(specialReady(s), true);
  assert.equal(
    playButtons(s, 'S', 'S').filter(
      (e) => e.type === 'special' && e.stage === 'fire',
    ).length,
    1,
  );
});

void test('a dry Dung Fu spends exactly once if the guard rescues Buttercup and keeps its bank otherwise', () => {
  for (const saved of [false, true]) {
    const s = chargedWave(1);
    marchingSheep(s, 60, -1);
    playButtons(s, 'S');
    for (let i = 0; i < 300 && s.meter.special; i++) playButtons(s);
    assert.equal(s.meter.guard?.atHit, 10);
    if (saved) marchingSheep(s, s.time - 0.26, 1);
    for (let i = 0; i < 120; i++) playButtons(s);
    assert.equal(specialCharge(s), saved ? 0 : 5);
    assert.equal(s.tally.lastSpecial?.uses, saved ? 2 : 1);
  }
});

void test('a level twenty checkpoint keeps even one kick and books the laser for the first unclaimed bank', () => {
  for (const kicks of [0, 1, 9, 10, 19, 20]) {
    const s = costAfterPayment(kicks);
    s.stop = 18;
    const run = checkpointOf(s, 'next');
    const text = encodeSave(FURY_SAVE, { ...defaultFurySave(), run });
    const copy = decodeSave(FURY_SAVE, () => text);
    assert.equal(copy.from, 'current');
    assert.deepEqual(copy.value.run, run);
    const resumed = createFury({ seed: 11, resume: copy.value.run });
    assert.equal(specialCharge(resumed), kicks >= 10 ? 15 : kicks);
    assert.equal(nextSpecial(resumed), kicks ? 'dung' : 'orbital');
    assert.equal(nextSpecial(resumed, Number(kicks > 0)), 'orbital');
  }
});

void test('a nine-hit v10 copter and a full time-locked v11 quake stay ready with the original draw and actual unspent kicks', () => {
  for (const [version, fill, id] of [
    [10, 9, 'copter'],
    [11, 19, 'quake'],
  ] as const) {
    const text = readFileSync(
      new URL('../fixtures/fury-save-v' + version + '.json', import.meta.url),
      'utf8',
    );
    const copy = decodeSave(FURY_SAVE, () => text);
    assert.equal(copy.from, 'migrated');
    const s = createFury({ seed: 777, resume: copy.value.run });
    s.phase = 'wave';
    marchingSheep(s, 20, 1);
    assert.equal(s.tally.hits, 29);
    assert.equal(specialCharge(s), 5);
    assert.equal(specialReady(s), true);
    assert.equal(s.tally.hits - (s.tally.lastSpecial?.atHit ?? 0), fill);
    assert.equal(s.tally.carriedKicks, undefined);
    assert.equal(nextSpecial(s), id);
    const current = encodeSave(FURY_SAVE, copy.value);
    assert.equal(JSON.parse(current).version, 17);
    assert.equal(current.includes('cooldownTicks'), false);
    assert.deepEqual(decodeSave(FURY_SAVE, () => current).value, copy.value);
  }
});

void test('old half teeth and prior migration credits convert once for partial, full and overfilled banks', () => {
  for (const version of [10, 11]) {
    for (let kicks = 0; kicks <= 24; kicks++) {
      const carry = Math.min(kicks, 5);
      const tally = {
        hits: 10 + kicks,
        carriedKicks: carry,
        cooldownTicks: 3900,
        lastSpecial: { atHit: 10, uses: 1 },
      };
      const text = JSON.stringify({
        version,
        data: { run: { stop: 29, tally } },
      });
      const save = decodeSave(FURY_SAVE, () => text).value;
      const current = encodeSave(FURY_SAVE, save);
      const s = createFury({
        seed: 11,
        resume: decodeSave(FURY_SAVE, () => current).value.run,
      });
      assert.equal(s.tally.hits, 10 + kicks);
      assert.equal(specialCharge(s), Math.min(20, (kicks + carry) * 2));
      assert.equal(current.includes('cooldownTicks'), false);
    }
  }
});
