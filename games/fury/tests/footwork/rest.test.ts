import assert from 'node:assert/strict';
import test from 'node:test';
import {
  nextSpecial,
  specialCharge,
  specialReady,
} from '../../src/sim/combat/charge';
import { commandShow } from '../../src/sim/types/command';
import { specialCost } from '../../src/sim/types/special';
import type { FuryState } from '../../src/sim/types/types';
import { settledTap } from '../rhythm/fingering';
import { STEP } from '../../src/sim/tuning';
import {
  lessonWave,
  marchingSheep,
  playButtons,
  checkBankedTap,
} from '../combat/entrants';

function until(s: FuryState, tick: number) {
  while (s.step < tick && s.phase !== 'dead') playButtons(s);
}
function stage(hits = specialCost(45)) {
  const s = lessonWave();
  s.tally.hits = hits;
  s.grid.beat = 1 / 3;
  marchingSheep(s, 30, 1);
  return s;
}
function phrase(s: FuryState, other = false) {
  const base = s.step;
  if (other) {
    playButtons(s, 'L');
    until(s, base + 20);
    playButtons(s, 'L');
    until(s, base + 40);
    playButtons(s, 'P');
    until(s, base + 60);
    return;
  }
  for (const [i, key] of (['L', 'R', 'R', 'L', 'P', 'R'] as const).entries()) {
    until(s, base + Math.round((i * 140) / 6));
    playButtons(s, key);
  }
  until(s, base + 140);
}
function launch(s: FuryState) {
  phrase(s);
  marchingSheep(s, s.time, -1);
  return playButtons(s, 'S');
}

void test('a learned move on zero, partial and gold banks pays without spending the orbital or changing the next ordinary draw', () => {
  for (const bank of [0, 7, specialCost(45)]) {
    const s = stage(bank);
    s.tally.drawnSpecial = 'orbital';
    s.tally.orbitalAt = 0;
    const events = launch(s);
    assert.deepEqual(
      events.filter((e) => e.type === 'footwork'),
      [{ type: 'footwork', code: 'LRRL.RR', side: -1, points: 46000 }],
    );
    assert.equal(s.tally.lastSpecial, undefined);
    assert.equal(s.tally.orbitalAt, 0);
    assert.equal(nextSpecial(s), 'orbital');
    assert.equal(specialCharge(s), bank);
    until(s, s.step + commandShow('LRRL.RR').ticks);
    assert.equal(specialReady(s), bank === specialCost(s.stop));
  }
});

void test('an exact repeat preserves gold through duplicate S inputs and only the next ordinary S spends it', () => {
  const s = stage();
  launch(s);
  until(s, s.step + commandShow('LRRL.RR').ticks);
  phrase(s);
  const rest = playButtons(s, 'S', 'S');
  assert.deepEqual(
    rest.filter((e) => e.type === 'switchTricks' || e.type === 'special'),
    [{ type: 'switchTricks', code: 'LRRL.RR', side: -1 }],
  );
  assert.equal(specialReady(s), true);
  marchingSheep(s, s.time, -1);
  const regular = playButtons(s, 'S');
  assert.deepEqual(
    regular.filter((e) => e.type === 'special'),
    [{ type: 'special', stage: 'fire', id: 'quake' }],
  );
  assert.equal(s.tally.lastSpecial?.uses, 1);
  assert.equal(specialCharge(s), 0);
});

void test('a real kick completing the ordinary charge on a cooling command still earns the ready chime', () => {
  const s = stage(specialCost(45) - 1);
  launch(s);
  until(s, s.step + commandShow('LRRL.RR').ticks);
  phrase(s);
  marchingSheep(s, s.time, -1);
  const events = playButtons(s, 'S', 'L');
  assert.deepEqual(
    events.filter((e) => e.type === 'special' || e.type === 'switchTricks'),
    [
      { type: 'special', stage: 'ready', id: 'quake' },
      { type: 'switchTricks', code: 'LRRL.RR', side: -1 },
    ],
  );
  assert.equal(specialReady(s), true);
});

void test('one recovery second can start another pattern while an active performer takes no queued S', () => {
  const s = stage(0);
  launch(s);
  const boot = s.step;
  const blocked = playButtons(s, 'S');
  assert.equal(blocked.filter((e) => e.type === 'special').length, 0);
  until(s, boot + commandShow('LRRL.RR').ticks);
  phrase(s, true);
  const go = playButtons(s, 'S');
  assert.deepEqual(
    go.filter((e) => e.type === 'special'),
    [
      {
        type: 'special',
        id: 'quake',
        stage: 'fire',
        footwork: { code: 'LLRR.LL', side: -1 },
      },
    ],
  );
  assert.equal(specialCharge(s), 0);
});

void test('the same move rests fourteen active seconds including dry runs and excluding a pause on the perk screen', () => {
  for (const offset of [-1, 0]) {
    const s = stage(0);
    phrase(s);
    playButtons(s, 'S');
    const first = s.step;
    until(s, first + 400);
    s.phase = 'pick';
    until(s, s.step + 180);
    s.phase = 'wave';
    until(s, first + 180 + 14 / STEP + offset - 141);
    phrase(s);
    const events = playButtons(s, 'S');
    assert.equal(
      events.filter((e) => e.type === 'switchTricks').length,
      offset === -1 ? 1 : 0,
    );
    assert.equal(
      events.filter((e) => e.type === 'special' && e.stage === 'fire').length,
      offset === 0 ? 1 : 0,
    );
  }
});

void test('a command during a missed ordinary guard preserves its pending refund for an actual approach', () => {
  const s = stage();
  playButtons(s, 'S');
  phrase(s);
  const start = playButtons(s, 'S');
  assert.equal(
    start.filter((e) => e.type === 'special' && e.stage === 'fire').length,
    1,
  );
  assert.equal(specialCharge(s), 0);
  until(s, 210);
  assert.equal(s.meter.refund, 'banked');
  assert.equal(specialCharge(s), specialCost(s.stop));
  until(s, 460);
  marchingSheep(s, s.time, -1);
  const hit = playButtons(s, 'S');
  assert.deepEqual(
    hit.filter((e) => e.type === 'special' && e.stage === 'fire'),
    [{ type: 'special', stage: 'fire', id: 'quake' }],
  );
  assert.equal(s.tally.lastSpecial?.uses, 1);
});

void test('the last earning kick during a command offers SPECIAL immediately and the curtain never chimes twice', () => {
  for (const missing of [0, 1]) {
    const s = stage(specialCost(45) - missing);
    launch(s);
    const start = s.step;
    until(s, start + 40);
    marchingSheep(s, s.time, -1);
    const kick = playButtons(s, 'L');
    assert.equal(
      kick.filter((e) => e.type === 'special' && e.stage === 'ready').length,
      missing,
    );
    assert.equal(specialReady(s), true);
    until(s, start + commandShow('LRRL.RR').ticks - 1);
    const cues = playButtons(s).filter(
      (e) => e.type === 'special' && e.stage === 'ready',
    );
    assert.equal(cues.length, 0);
    assert.equal(specialReady(s), true);
  }
});

void test('a complete phrase during a show launches immediately and leaves the bank intact for a fresh SPECIAL', () => {
  const s = stage();
  launch(s);
  const end = s.step + commandShow('LRRL.RR').ticks;
  until(s, end - 83);
  phrase(s, true);
  const fired = settledTap(s).filter((e) => e.type === 'special');
  assert.deepEqual(fired, [
    {
      type: 'special',
      id: 'quake',
      stage: 'fire',
      footwork: { code: 'LLRR.LL', side: -1 },
    },
  ]);
  assert.ok(s.step < end);
  assert.equal(specialCharge(s), specialCost(s.stop));
  until(s, s.step + commandShow('LLRR.LL').ticks);
  assert.equal(specialReady(s), true);
  marchingSheep(s, s.time, -1);
  const fresh = settledTap(s);
  assert.deepEqual(
    fresh.filter((e) => e.type === 'special'),
    [{ type: 'special', stage: 'fire', id: 'quake' }],
  );
  assert.equal(s.tally.lastSpecial?.uses, 1);
});

function checkProtectedFinish(s: FuryState) {
  const finish = settledTap(s);
  assert.deepEqual(
    finish.filter((e) => e.type === 'special' || e.type === 'switchTricks'),
    [],
  );
  checkBankedTap(s);
}

void test('both SP orders finishing inside a show or across its last tick protect the terminal S only', () => {
  for (const start of [-7, -2])
    for (const powerFirst of [false, true]) {
      const s = stage();
      launch(s);
      const end = s.step + commandShow('LRRL.RR').ticks;
      until(s, end + start - 1);
      playButtons(s, powerFirst ? 'P' : 'sDown');
      until(s, end + start + 3);
      playButtons(
        s,
        powerFirst ? { key: 'S', held: 'P' } : { key: 'P', held: 'S' },
      );
      playButtons(s, 'sUp');
      until(s, end + 17);
      checkProtectedFinish(s);
      assert.equal(s.meter.special?.startTick, end + 27);
    }
});

void test('an S first overlap on a cooling repeat cancels the switch request without taking the bank', () => {
  const s = stage();
  launch(s);
  until(s, s.step + commandShow('LRRL.RR').ticks);
  phrase(s);
  playButtons(s, 'sDown');
  assert.equal(s.meter.solo?.kind, 'switch');
  until(s, s.step + 3);
  const events = playButtons(s, { key: 'P', held: 'S' }, 'sUp');
  assert.deepEqual(
    events.filter((e) => e.type === 'special' || e.type === 'switchTricks'),
    [],
  );
  assert.equal(s.meter.solo, undefined);
  checkProtectedFinish(s);
});

void test('a split POWER then SPECIAL on either side of the show ending protects the final boot tap only', () => {
  for (const offset of [-4, 4]) {
    const s = stage();
    launch(s);
    const end = s.step + commandShow('LRRL.RR').ticks;
    const split = end + offset;
    for (const [i, key] of (
      ['L', 'L', 'P', 'R', 'P', 'R', 'P'] as const
    ).entries()) {
      until(s, split - 10 - (6 - i) * 20 - 1);
      playButtons(s, key);
    }
    until(s, split - 1);
    settledTap(s);
    until(s, split + 9);
    checkProtectedFinish(s);
    assert.equal(s.meter.special?.startTick, split + 19);
  }
});
