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

function cooling(ticks: number) {
  const s = chargedWave(1);
  s.tally.cooldownTicks = ticks;
  marchingSheep(s, 60, -1);
  return s;
}

void test('a paid shake keeps the next ten kicks but ignores SPECIAL until the first tick after 33 combat seconds', () => {
  const s = chargedWave();
  marchingSheep(s, 60, -1);
  marchingSheep(s, 0, 1);
  playButtons(s, 'S');
  assert.deepEqual(s.tally.lastSpecial, { atHit: 10, uses: 1 });
  assert.equal(s.tally.cooldownTicks, 3960);
  s.tally.hits += 10;
  for (let i = 1; i < 3960; i++) {
    const events = playButtons(s, 'S', 'S');
    assert.equal(
      events.find((e) => e.type === 'special'),
      undefined,
    );
  }
  assert.equal(s.tally.cooldownTicks, 1);
  assert.equal(specialCharge(s), 10);
  assert.equal(specialReady(s), false);
  const events = playButtons(s, 'S', 'S');
  assert.equal(s.tally.cooldownTicks, undefined);
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'special' ? [e.stage] : [])),
    ['ready', 'fire'],
  );
});

void test('only a PERFECT kick buys another twelve combat ticks and the next press in the same frame can spend them', () => {
  for (const [at, grade, ticks] of [
    [0, 'perfect', 0],
    [0.14, 'good', 12],
    [0.5, 'whiff', 12],
  ] as const) {
    const s = cooling(13);
    s.tally.hits--;
    marchingSheep(s, at, -1);
    const events = playButtons(s, 'S', 'L', 'S', 'S');
    assert.equal(s.pony.lastKick.grade, grade);
    assert.equal(s.tally.cooldownTicks ?? 0, ticks);
    assert.deepEqual(
      events.flatMap((e) => (e.type === 'special' ? [e.stage] : [])),
      grade === 'perfect' ? ['ready', 'fire'] : [],
    );
  }
});

void test('the clock waits for combat and a late tenth kick calls ready only once', () => {
  const s = cooling(1);
  s.tally.hits--;
  for (const phase of [
    'intro',
    'lull',
    'pick',
    'travel',
    'clear',
    'dead',
  ] as const) {
    s.phase = phase;
    playButtons(s);
    assert.equal(s.tally.cooldownTicks, 1, phase);
  }
  s.phase = 'wave';
  const wait = playButtons(s);
  assert.equal(s.tally.cooldownTicks, undefined);
  assert.equal(
    wait.find((e) => e.type === 'special'),
    undefined,
  );
  marchingSheep(s, s.time, 1);
  const ready = playButtons(s, 'R');
  assert.deepEqual(
    ready.filter((e) => e.type === 'special'),
    [{ type: 'special', id: 'dung', stage: 'ready' }],
  );
  assert.equal(specialReady(s), true);
});

void test('a dry Dung Fu starts no cooldown unless the guard actually rescues Buttercup', () => {
  for (const saved of [false, true]) {
    const s = chargedWave(1);
    marchingSheep(s, 60, -1);
    playButtons(s, 'S');
    for (let i = 0; i < 300 && s.meter.special; i++) playButtons(s);
    assert.equal(s.tally.cooldownTicks, undefined);
    assert.equal(s.meter.guard?.atHit, 20);
    if (saved) marchingSheep(s, s.time - 0.26, 1);
    for (let i = 0; i < 120; i++) playButtons(s);
    assert.equal(s.tally.cooldownTicks, saved ? 3841 : undefined);
    assert.equal(specialCharge(s), saved ? 0 : 10);
    assert.equal(s.tally.lastSpecial?.uses, saved ? 2 : 1);
  }
});

void test('a level twenty checkpoint keeps earned moves and books the laser for the next unclaimed refill', () => {
  for (const available of [false, true]) {
    const s = cooling(2373);
    if (available) delete s.tally.cooldownTicks;
    s.stop = 18;
    const run = checkpointOf(s, 'next');
    const text = encodeSave(FURY_SAVE, { ...defaultFurySave(), run });
    const copy = decodeSave(FURY_SAVE, () => text);
    assert.equal(copy.from, 'current');
    assert.deepEqual(copy.value.run, run);
    const resumed = createFury({ seed: 11, resume: copy.value.run });
    assert.equal(resumed.tally.cooldownTicks, available ? undefined : 2373);
    assert.equal(specialCharge(resumed), 10);
    assert.equal(nextSpecial(resumed), available ? 'dung' : 'orbital');
    assert.equal(nextSpecial(resumed, Number(available)), 'orbital');
  }
});

void test('a v10 player with nine kicks keeps all nine, the copter and no new time debt', () => {
  const text = readFileSync(
    new URL('../fixtures/fury-save-v10.json', import.meta.url),
    'utf8',
  );
  const copy = decodeSave(FURY_SAVE, () => text);
  assert.equal(copy.from, 'migrated');
  const s = createFury({ seed: 777, resume: copy.value.run });
  assert.equal(specialCharge(s), 9);
  assert.equal(nextSpecial(s), 'copter');
  assert.equal(s.tally.cooldownTicks, undefined);
  assert.equal(JSON.parse(encodeSave(FURY_SAVE, copy.value)).version, 11);
});

void test('a forged cooldown needs a paid receipt and cannot run beyond the full recovery', () => {
  for (const [uses, cooldownTicks, remaining] of [
    [1, 0, 0],
    [1, -3, 0],
    [1, 3961, 0],
    [0, 3, 0],
    [1, 3960, 3960],
  ] as const) {
    const tally = { hits: 25, lastSpecial: { atHit: 10, uses }, cooldownTicks };
    const save = FURY_SAVE.parse({ run: { stop: 3, tally } });
    assert.equal(save?.run?.tally.cooldownTicks ?? 0, remaining);
  }
});
