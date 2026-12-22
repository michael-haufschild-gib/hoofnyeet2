import assert from 'node:assert/strict';
import test from 'node:test';
import { kickable } from '../../src/sim/combat/kick';
import { applyFury, furySim } from '../../src/sim/def';
import { levelMarks } from '../../src/sim/gear/rank';
import { STEP, WHIFF_LOCK } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { playButtons } from '../combat/entrants';
import {
  collectorBot,
  playFury,
  recordFury,
  specialBot,
} from '../support/fury-bot';

function until(s: FuryState, step: number) {
  while (s.step < step && s.phase !== 'dead') playButtons(s);
  assert.equal(s.step, step);
}

function lesson(stop: number) {
  const start = furySim.create({ seed: 11, perks: ['pinball'] }, []);
  return furySim.create(
    { seed: 11, resume: { ...start.checkpoint, stop } },
    [],
  );
}

void test('twenty-five practice kicks preserve whiff reactions, leg recovery and the S earned after warm-up', () => {
  for (const tutorial of [true, false]) {
    const s = furySim.create({ seed: 11, tutorial }, []);
    until(s, 144);
    let whiffs = 0;
    for (let i = 0; i < 25; i++) {
      until(s, 144 + i * 15);
      const events = playButtons(s, i % 2 === 0 ? 'L' : 'R');
      whiffs += events.filter(
        (e) => e.type === 'kick' && e.grade === 'whiff',
      ).length;
    }
    assert.equal(whiffs, 25);
    assert.equal(s.tally.whiffs, 25);
    assert.equal(s.pony.whiffs, 3);
    assert.equal(s.pony.locks[-1], 505 * STEP + WHIFF_LOCK);
    assert.equal(levelMarks(s), 30);
    playFury(s, (state) => state.phase === 'clear');
    assert.equal(s.phase, 'clear');
    assert.equal(s.rank, 'S');
    assert.equal(s.tally.tricks, 2);
    assert.equal(levelMarks(s), 82);
    assert.equal(s.tally.style, 3);
    assert.equal(s.tally.coins, 46);
    playFury(s, (state) => state.stop === 1);
    playButtons(s, 'R');
    assert.equal(s.tally.whiffs, 26);
    assert.equal(levelMarks(s), 30);
  }
});

void test('the first reachable sweet or tomato starts judging on that very tick even if the wrong hoof goes first', () => {
  for (const [stop, tick, wrong] of [
    [1, 510, 'L'],
    [2, 533, 'R'],
  ] as const) {
    const s = lesson(stop);
    until(s, tick - 2);
    playButtons(s, wrong === 'L' ? 'R' : 'L');
    assert.equal(
      s.enemies.some((e) => kickable(s, e, e.side)),
      false,
    );
    assert.equal(levelMarks(s), 30);
    playButtons(s, wrong);
    assert.equal(
      s.enemies.find((e) => kickable(s, e, e.side))?.actor,
      stop === 1 ? 'frosty' : 'tomato',
    );
    assert.equal(s.tally.hits, 0);
    assert.equal(s.tally.whiffs, 2);
    assert.equal(levelMarks(s), 27);
  }
});

void test('Whiff Insurance still pays five coins and charges the first paid miss against the grade', () => {
  const s = furySim.create(
    { seed: 11, tutorial: true, perks: ['salvage'] },
    [],
  );
  playButtons(s, 'L');
  assert.equal(s.tally.coins, 0);
  assert.equal(levelMarks(s), 30);
  until(s, 215);
  playButtons(s, 'R');
  assert.equal(s.tally.coins, 5);
  assert.equal(levelMarks(s), 27);
  playButtons(s, 'L');
  assert.equal(s.tally.coins, 5);
  assert.equal(levelMarks(s), 24);
});

void test('the first post-lesson intro counts every miss toward the grade', () => {
  const s = lesson(3);
  playButtons(s, 'L', 'R');
  assert.equal(s.tally.whiffs, 2);
  assert.equal(levelMarks(s), 24);
});

void test('travel, Continue and Again judge the same first tomato and preserve a banked AUTO through the first graded level', () => {
  const seed = 26;
  const { state: live } = recordFury(
    { seed },
    collectorBot(['pinball']),
    (s) => s.stop === 1 && s.phase === 'travel',
  );
  // Grade ordinary kicks here. An earned Rampage can already reach the tomato.
  live.meter.rage = 0;
  live.meter.meter = 0;
  while (live.phase === 'travel') playButtons(live);
  assert.deepEqual(live.perks, ['pinball', 'defib']);
  const resume = live.checkpoint;
  const fresh = furySim.create({ seed, resume }, []);
  const again = furySim.create(
    { seed, resume: { ...resume, tries: 1 }, retry: 'death' },
    [],
  );
  for (const s of [fresh, again, live]) {
    const start = s.levelStep;
    const misses = s.tally.whiffs;
    until(s, start + 531);
    playButtons(s, 'L');
    assert.equal(s.tally.whiffs, misses + 1);
    assert.equal(levelMarks(s), 30);
    playButtons(s, 'R');
    assert.equal(
      s.enemies.find((e) => kickable(s, e, e.side))?.actor,
      'tomato',
    );
    assert.equal(s.tally.whiffs, misses + 2);
    assert.equal(levelMarks(s), 27);
  }
  while (live.stop === 2 && live.phase !== 'dead' && live.time < 120) {
    playButtons(live);
    specialBot(live, (action) => applyFury(live, action));
  }
  assert.equal(live.stop, 3);
  const fourth = live.checkpoint;
  assert.deepEqual(fourth.auto, { weapon: 'sun', copy: false });
  for (const s of [
    live,
    furySim.create({ seed, resume: fourth }, []),
    furySim.create(
      { seed, resume: { ...fourth, tries: 1 }, retry: 'death' },
      [],
    ),
  ]) {
    const misses = s.tally.whiffs;
    until(s, s.levelStep + 66);
    playButtons(s, 'L');
    assert.equal(s.meter.armed, true);
    assert.equal(s.tally.whiffs, misses);
    until(s, s.levelStep + 199);
    const fired = playButtons(s, 'R');
    assert.equal(fired.find((e) => e.type === 'super')?.weapon, 'sun');
    until(s, s.levelStep + 267);
    playButtons(s, 'L');
    assert.equal(s.tally.whiffs, misses + 1);
    assert.equal(levelMarks(s), 27);
  }
});

void test('the level two knockout lets the first press reach the tomato on travel and Continue but loses that reach on death', () => {
  const seed = 26;
  const { state: live } = recordFury(
    { seed },
    collectorBot(['pinball']),
    (s) => s.stop === 2,
  );
  const resume = live.checkpoint;
  for (const s of [live, furySim.create({ seed, resume }, [])]) {
    until(s, s.levelStep + 531);
    assert.equal(s.meter.opening, 'earned');
    const misses = s.tally.whiffs;
    const first = playButtons(s, 'L');
    assert.equal(Math.round((s.meter.until - s.time) / STEP), 960);
    assert.equal(first.find((e) => e.type === 'kill')?.actor, 'tomato');
    assert.equal(s.tally.whiffs, misses);
  }
  const tally = { ...resume.tally, deaths: resume.tally.deaths + 1 };
  const again = furySim.create(
    { seed, resume: { ...resume, tries: 1, tally }, retry: 'death' },
    [],
  );
  until(again, again.levelStep + 531);
  assert.equal(again.meter.opening, undefined);
  const misses = again.tally.whiffs;
  playButtons(again, 'L');
  assert.equal(again.tally.whiffs, misses + 1);
});
