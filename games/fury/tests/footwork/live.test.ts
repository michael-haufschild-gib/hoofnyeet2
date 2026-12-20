import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCost } from '../../src/sim/types/special';
import { decodeSave } from '../../../../packages/core/src/index';
import { FURY_SAVE } from '../../src/save/save';
import {
  specialCharge,
  specialReady,
  nextSpecial,
} from '../../src/sim/combat/charge';
import { DETONATION_TICKS } from '../../src/sim/combat/detonation';
import { commandShow } from '../../src/sim/types/command';
import { GUARD_TICKS, SPECIAL_TICKS } from '../../src/sim/combat/special';
import { furySim } from '../../src/sim/def';
import { checkpointOf } from '../../src/sim/fresh';
import { leadToFinal } from '../lessons/player';
import { STEP } from '../../src/sim/tuning';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { lessonWave, marchingSheep, playButtons } from '../combat/entrants';

const award = { type: 'footwork', code: 'LRRL.RR', side: -1, points: 46000 };
const badge = { code: 'LRRL.RR', side: -1 };

function stage() {
  const s = lessonWave();
  s.grid.beat = 1 / 3;
  marchingSheep(s, 8, 1);
  return s;
}

function until(s: FuryState, tick: number) {
  while (s.step < tick && s.phase !== 'dead') playButtons(s);
}

function paid(events: FuryEvent[]) {
  return events.filter((e) => e.type === 'footwork');
}

function phrase(s: FuryState) {
  const start = s.step;
  const half = Math.round(s.grid.beat / (2 * STEP));
  const line = ['L', 'R', 'R', 'L', 'P', 'R'] as const;
  for (const [i, key] of line.entries()) {
    until(s, start + (i < 4 ? i : i + 1) * half);
    playButtons(s, key);
  }
  until(s, start + 7 * half);
}

void test('a command pays once across two targets and repeated presses without spending the normal draw', () => {
  const s = stage();
  const forecast = nextSpecial(s);
  phrase(s);
  marchingSheep(s, s.time, -1);
  marchingSheep(s, s.time, 1);
  const events = playButtons(s, 'S', 'S', 'S');
  assert.deepEqual(
    events.filter((e) => e.type === 'special'),
    [{ type: 'special', id: 'quake', stage: 'fire', footwork: badge }],
  );
  assert.deepEqual(paid(events), [award]);
  assert.equal(s.tally.kills, 2);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(nextSpecial(s), forecast);
  assert.equal(specialCharge(s), specialCost(s.stop));
  assert.deepEqual(s.meter.special?.footwork, badge);
  assert.equal(s.footwork, undefined);
});

void test('a command reserved before a same-tick right hoof keeps the gold charge and the fresh hit', () => {
  const s = stage();
  phrase(s);
  marchingSheep(s, s.time, 1);
  marchingSheep(s, s.time, -1);
  const events = playButtons(s, 'S', 'R', 'S');
  assert.deepEqual(paid(events), [award]);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(s.tally.hits, specialCost(s.stop) + 1);
  assert.equal(specialCharge(s), specialCost(s.stop));
});

void test('a command and the last earning kick on one tick leave the freshly earned ordinary S intact', () => {
  const s = stage();
  s.tally.hits = specialCost(s.stop) - 1;
  phrase(s);
  marchingSheep(s, s.time, -1);
  marchingSheep(s, s.time, 1);
  const events = playButtons(s, 'S', 'L', 'S');
  assert.deepEqual(
    events.filter((e) => e.type === 'special' && e.stage === 'fire'),
    [{ type: 'special', stage: 'fire', id: 'quake', footwork: badge }],
  );
  assert.deepEqual(paid(events), [award]);
  assert.equal(specialCharge(s), specialCost(s.stop));
  assert.equal(s.tally.lastSpecial, undefined);
});

void test('a dry guard clears the phrase without upgrading the next ordinary release', () => {
  const s = stage();
  phrase(s);
  const first = playButtons(s, 'S');
  assert.deepEqual(paid(first), []);
  const end = s.step + commandShow('LRRL.RR').ticks + GUARD_TICKS;
  phrase(s);
  assert.deepEqual(
    playButtons(s, 'S').filter((e) => e.type === 'special'),
    [],
  );
  until(s, end);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(specialCharge(s), specialCost(s.stop));
  marchingSheep(s, s.time, -1);
  const replay = playButtons(s, 'S');
  assert.deepEqual(
    replay.filter((e) => e.type === 'special' && e.stage === 'fire'),
    [{ type: 'special', id: 'quake', stage: 'fire' }],
  );
  assert.deepEqual(paid(replay), []);
});

void test('a lingering command earns exactly one confirmation when its guard saves a heart', () => {
  const s = stage();
  phrase(s);
  assert.deepEqual(paid(playButtons(s, 'S')), []);
  until(s, s.step + commandShow('LRRL.RR').ticks);
  assert.deepEqual(s.meter.guard?.footwork, badge);
  marchingSheep(s, s.time - 0.26, 1);
  const save = playButtons(s);
  assert.deepEqual(paid(save), [award]);
  assert.equal(save.find((e) => e.type === 'bonk')?.guarded, 'saved');
  marchingSheep(s, s.time - 0.26, 1);
  assert.deepEqual(paid(playButtons(s)), []);
  assert.equal(s.tally.hurts, 0);
  assert.equal(s.tally.lastSpecial, undefined);
});

void test('a command canceled by the last enemy falling to a detonation produces neither launch nor payment', () => {
  const s = stage();
  phrase(s);
  s.meter.detonationTick = s.step + 1 - DETONATION_TICKS;
  const events = playButtons(s, 'S');
  assert.equal(s.phase, 'lull');
  assert.deepEqual(
    events.filter((e) => e.type === 'special' || e.type === 'footwork'),
    [],
  );
  assert.equal(s.meter.special, undefined);
  assert.equal(specialCharge(s), specialCost(s.stop));
});

void test('a version nine carry credit survives a command until the ordinary special spends it once', () => {
  const text = JSON.stringify({
    version: 9,
    data: { run: { stop: 45, tally: { hits: 4 } } },
  });
  const saved = decodeSave(FURY_SAVE, () => text);
  assert.equal(saved.from, 'migrated');
  const s = furySim.create({ seed: 11, resume: saved.value.run }, []);
  s.phase = 'wave';
  s.grid.beat = 1 / 3;
  s.tally.drawnSpecial = 'quake';
  assert.equal(specialCharge(s), 16);
  marchingSheep(s, 6, 1);
  for (let i = 0; i < 7; i++) {
    const right = i % 2 === 0;
    marchingSheep(s, s.time + 0.14, right ? 1 : -1);
    playButtons(s, right ? 'R' : 'L');
    until(s, s.step + 19);
  }
  assert.equal(specialCharge(s), 23);
  marchingSheep(s, s.time, -1);
  marchingSheep(s, s.time + 20 * STEP, 1);
  phrase(s);
  assert.equal(specialReady(s), true);
  assert.equal(s.tally.hits, 13);
  marchingSheep(s, s.time, -1);
  assert.deepEqual(paid(playButtons(s, 'S')), [award]);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(s.tally.carriedKicks, 12);
  assert.equal(specialCharge(s), specialCost(s.stop));
  until(s, s.step + commandShow('LRRL.RR').ticks);
  marchingSheep(s, s.time, -1);
  playButtons(s, 'S');
  assert.deepEqual(s.tally.lastSpecial, { atHit: 13, uses: 1 });
  assert.equal(s.tally.carriedKicks, undefined);
  assert.equal(specialCharge(s), 0);
});

void test('a queued leg contributes only its physical press, while raw taps still resolve on time', () => {
  const s = stage();
  s.pony.locks[-1] = 6 * STEP;
  playButtons(s, 'L');
  assert.equal(s.pony.aim, -1);
  until(s, 5);
  const events = playButtons(s);
  assert.equal(events.filter((e) => e.type === 'kick').length, 1);
  assert.deepEqual(s.footwork, [{ key: 'L', tick: 1, beat: 1 / 3 }]);
  const again = furySim.create({ seed: s.seed, resume: checkpointOf(s) }, []);
  assert.equal(again.footwork, undefined);
});

void test('a command that starts in the last wave crosses the boss announcement with its original tempo', () => {
  const s = lessonWave();
  s.wave = 1;
  s.grid.beat = 0.5;
  marchingSheep(s, 40 * STEP, 1);
  phrase(s);
  assert.equal(s.phase, 'boss');
  assert.notEqual(s.grid.beat, 0.5);
  marchingSheep(s, s.time, -1);
  const events = playButtons(s, 'S');
  assert.deepEqual(paid(events), [award]);
});

void test('a command ending during the previous orbital cannot trigger silently on the first tick of fresh charge', () => {
  const s = stage();
  s.tally.drawnSpecial = 'orbital';
  marchingSheep(s, s.time, -1);
  playButtons(s, 'S');
  s.tally.hits += specialCost(s.stop);
  phrase(s);
  assert.equal(s.meter.special?.id, 'orbital');
  assert.deepEqual(
    playButtons(s, 'S').filter(
      (e) => e.type === 'special' || e.type === 'footwork',
    ),
    [],
  );
  until(s, 1 + SPECIAL_TICKS.orbital);
  assert.equal(specialReady(s), true);
  assert.equal(s.footwork, undefined);
  const events = playButtons(s, 'S');
  assert.equal(
    events.filter((e) => e.type === 'special' && e.stage === 'fire').length,
    1,
  );
  assert.equal(s.meter.special?.footwork, undefined);
});

void test('a lethal contact discards the partial phrase and leaves the restart clean', () => {
  const s = stage();
  s.pony.hearts = 1;
  marchingSheep(s, s.time - 0.26, 1);
  playButtons(s, 'L');
  assert.equal(s.phase, 'dead');
  assert.equal(s.footwork, undefined);
  assert.equal(
    furySim.create({ seed: s.seed, resume: s.checkpoint }, []).footwork,
    undefined,
  );
});

void test('an extra kick before a terminal S rejects the mistaken phrase without touching the bank', () => {
  const s = stage();
  phrase(s);
  marchingSheep(s, s.time, -1);
  const events = playButtons(s, 'L', 'S');
  assert.deepEqual(
    events.filter((e) => e.type === 'special'),
    [],
  );
  assert.deepEqual(paid(events), []);
  assert.deepEqual(s.footwork, [{ tick: s.step, key: 'L', beat: 1 / 3 }]);
  assert.equal(specialReady(s), true);
});

function lateShow(stop = 45) {
  const s = lessonWave();
  s.stop = stop;
  s.grid.beat = 1 / 3;
  marchingSheep(s, 15, 1);
  const code = stop < 45 ? 'LLRR.LL' : 'LRRL.RR';
  leadToFinal(s, code);
  const start = s.step + 1;
  const first = commandShow(code).strikes[0];
  if (!first) assert.fail('Missing contact');
  if (first.tick > 0) {
    playButtons(s, 'S');
    until(s, start + first.tick - 1);
  }
  marchingSheep(s, s.time, -1);
  const hit = first.tick > 0 ? playButtons(s) : playButtons(s, 'S');
  assert.equal(paid(hit)[0]?.code, code);
  const end = start + commandShow(code).ticks + 120;
  return { s, end };
}

void test('a paid command earns a second of harmless cover from level 31 and the first uncovered step can hurt', () => {
  for (const stop of [29, 30]) {
    const { s, end } = lateShow(stop);
    const firstOpen = end + (stop === 30 ? 120 : 0);
    until(s, firstOpen - 2);
    marchingSheep(s, s.time - 0.26, 1);
    const last = playButtons(s);
    assert.equal(
      last.find((e) => e.type === 'bonk')?.guarded,
      stop === 30 ? undefined : 'covered',
    );
    assert.deepEqual(paid(last), []);
    assert.equal(s.tally.hurts, 0);
    assert.equal(s.meter.guard?.untilTick, end);
    marchingSheep(s, s.time - 0.26, -1);
    playButtons(s);
    assert.equal(s.tally.hurts, 1);
    assert.equal(s.meter.guard, undefined);
    assert.equal(specialCharge(s), specialCost(s.stop));
  }
});

void test('a second command queued in the breather replaces the guard and earns two extra seconds without stacking', () => {
  const { s, end } = lateShow();
  for (const [i, key] of (['L', 'L', 'P', 'sDown'] as const).entries()) {
    until(s, end + i * 20);
    playButtons(s, key);
  }
  assert.equal(s.meter.solo?.kind, 'command');
  assert.equal(s.meter.guard?.untilTick, end);
  until(s, end + 67);
  marchingSheep(s, s.time - 0.26, 1);
  const launched = playButtons(s, 'sUp');
  assert.deepEqual(
    paid(launched).map((e) => e.code),
    ['LLRR.LL'],
  );
  assert.deepEqual(s.meter.scored, ['LRRL.RR', 'LLRR.LL']);
  assert.equal(s.meter.guard, undefined);
  const open = s.step + commandShow('LLRR.LL').ticks + 120 + 240;
  until(s, open - 2);
  marchingSheep(s, s.time - 0.26, 1);
  assert.deepEqual(paid(playButtons(s)), []);
  assert.equal(s.tally.hurts, 0);
  marchingSheep(s, s.time - 0.26, 1);
  playButtons(s);
  assert.equal(s.tally.hurts, 1);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(specialCharge(s), specialCost(s.stop));
});

void test('a resting repeat cannot refresh cover or spend the ordinary bank', () => {
  const { s, end } = lateShow();
  until(s, end - 40);
  phrase(s);
  const repeat = playButtons(s, 'S');
  assert.equal(repeat.find((e) => e.type === 'switchTricks')?.code, 'LRRL.RR');
  assert.deepEqual(paid(repeat), []);
  assert.equal(s.meter.guard?.untilTick, end);
  until(s, end + 120);
  assert.equal(s.meter.guard, undefined);
  assert.equal(specialCharge(s), specialCost(s.stop));
});

void test('a regular special played during the breather keeps exactly its own second of cover', () => {
  const { s, end } = lateShow();
  until(s, end + 1);
  marchingSheep(s, s.time, 1);
  playButtons(s, 'S');
  assert.equal(s.meter.special?.id, 'quake');
  assert.equal(s.meter.guard, undefined);
  const open = s.step + SPECIAL_TICKS.quake + 120;
  until(s, open - 2);
  marchingSheep(s, s.time - 0.26, 1);
  assert.equal(
    playButtons(s).find((e) => e.type === 'bonk')?.guarded,
    'covered',
  );
  marchingSheep(s, s.time - 0.26, 1);
  playButtons(s);
  assert.equal(s.tally.hurts, 1);
  assert.equal(s.tally.lastSpecial?.uses, 1);
});
