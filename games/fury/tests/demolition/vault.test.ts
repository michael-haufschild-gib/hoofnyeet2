import assert from 'node:assert/strict';
import test from 'node:test';
import {
  demolitionDamage,
  demolitionDouble,
  demolitionFlight,
  demolitionResult,
  demolitionSide,
  DEMOLITION_FLIGHT,
  DEMOLITION_LIMIT,
  DEMOLITION_GO,
  workshopTick,
} from '../../src/sim/demolition';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { playButtons } from '../combat/entrants';
import { stepOnce } from '../support/fury-bot';

function yard(level = 15) {
  const s = createFury({ seed: 11 });
  s.stop = level - 1;
  s.phase = 'travel';
  s.since = STEP - 1.8;
  stepOnce(s);
  if (!s.demolition) throw new Error('Missing yard after level ' + level);
  for (let i = 1; i < DEMOLITION_GO; i++) stepOnce(s);
  return { s, round: s.demolition };
}

void test('one Buttercup launches on each broken panel, lands before the next and keeps the finishing side on every prop', () => {
  for (let level = 15; level <= 240; level += 15) {
    const { s, round } = yard(level);
    const first = demolitionSide(round);
    const landings = [];
    assert.equal(demolitionFlight(round), 1);
    for (let i = 0; i < 600 && demolitionResult(round) === 'playing'; i++) {
      const last = round.jumpedAt;
      const side = demolitionSide(round);
      playButtons(s, 'L', 'R');
      if (last === round.jumpedAt) {
        assert.equal(demolitionSide(round), side);
        continue;
      }
      if (last !== undefined) assert.ok(round.ticks - last >= 81);
      assert.equal(round.jumpedAt, round.ticks);
      assert.equal(demolitionFlight(round), 0);
      landings.push(demolitionSide(round));
    }
    assert.deepEqual(landings, [-first, first, -first]);
    assert.equal(demolitionResult(round), 'wrecked');
    assert.equal(demolitionSide(round), -first);
  }
});

void test('paired blows on takeoff, queued heels in the air and both keys at landing agree with the lit pads', () => {
  const { s, round } = yard();
  assert.equal(demolitionDamage(round), 144);
  assert.equal(demolitionSide(round), -1);
  assert.equal(demolitionDouble(round, 1), false);
  round.damage = 34;
  const launch = playButtons(s, 'L', 'R', 'L', 'R');
  assert.deepEqual(
    launch.flatMap((e) =>
      e.type === 'kick' ? [[e.side, e.grade, e.demolition]] : [],
    ),
    [
      [-1, 'perfect', { damage: 36, reaction: 'break' }],
      [1, 'perfect', { damage: 38, reaction: 'dent' }],
    ],
  );
  assert.equal(demolitionSide(round), 1);
  for (let i = 1; i < 9; i++) assert.deepEqual(stepOnce(s), []);
  assert.deepEqual(
    stepOnce(s).flatMap((e) => (e.type === 'kick' ? [[e.side, e.grade]] : [])),
    [
      [-1, 'perfect'],
      [1, 'perfect'],
    ],
  );
  assert.equal(round.damage, 42);
  while (round.ticks < 28) stepOnce(s);
  assert.equal(demolitionFlight(round), 0.5);
  while (round.ticks < 55) stepOnce(s);
  assert.equal(demolitionFlight(round), 1);
  while (round.ticks < 71) stepOnce(s);
  assert.equal(demolitionDouble(round, -1), true);
  const later = structuredClone(s);
  assert.deepEqual(
    playButtons(s, 'L', 'R').flatMap((e) =>
      e.type === 'kick' ? [e.grade] : [],
    ),
    ['perfect', 'perfect'],
  );
  stepOnce(later);
  if (!later.demolition) throw new Error('No landing');
  assert.equal(demolitionDouble(later.demolition, -1), false);
  assert.equal(demolitionDouble(later.demolition, 1), true);
  assert.deepEqual(
    playButtons(later, 'L', 'R').flatMap((e) =>
      e.type === 'kick' ? [e.grade] : [],
    ),
    ['good', 'perfect'],
  );
});

void test('a final-tick panel failure lets the airborne pony land over a frozen timeout with no extra score', () => {
  const { s, round } = yard();
  assert.equal(DEMOLITION_LIMIT * STEP, 45);
  for (let i = 1; i < DEMOLITION_LIMIT; i++) stepOnce(s);
  round.damage = 34;
  playButtons(s, 'L');
  assert.equal(demolitionResult(round), 'timeout');
  assert.equal(demolitionFlight(round), 0);
  for (let i = 0; i < DEMOLITION_FLIGHT; i++) playButtons(s, 'R', 'L');
  assert.equal(demolitionFlight(round, workshopTick(s.step - s.levelStep)), 1);
  assert.equal(round.damage, 36);
  assert.equal(round.ticks, 5400);
  assert.equal(s.phase, 'demolition');
});
