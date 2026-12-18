import assert from 'node:assert/strict';
import test from 'node:test';
import { noteKick, trickAfter } from '../src/sim/gear/tricks';
import {
  gradeLevel,
  hatsWorn,
  levelMarks,
  MAX_HATS,
  rankFor,
} from '../src/sim/gear/rank';
import { createFury, tapFury } from '../src/sim/sim';
import { rampage, stokeRage } from '../src/sim/combat/slay';
import { RAMPAGE_TIME, SWEET } from '../src/sim/tuning';
import type { FuryEvent, FuryState, Side } from '../src/sim/types/types';
import { stepOnce } from './support/fury-bot';

function tricksIn(events: readonly FuryEvent[]) {
  return events.flatMap((ev) => (ev.type === 'trick' ? [ev.id] : []));
}

function kickPerfect(s: FuryState, sides: readonly Side[]) {
  for (const side of sides) noteKick(s, side, 'perfect');
  return tricksIn(s.events);
}

void test('a tap at thin air is a whiff, and a tap in the sweet zone is a PERFECT kill', () => {
  const s = createFury({ seed: 7 });
  while (s.enemies.length === 0) stepOnce(s);
  tapFury(s, 1);
  const miss = stepOnce(s).find((ev) => ev.type === 'kick');
  assert.equal(miss?.type === 'kick' && miss.grade, 'whiff');
  let near = s.enemies.find((e) => e.d <= SWEET - 6);
  while (!near) {
    stepOnce(s);
    near = s.enemies.find((e) => e.d <= SWEET - 6);
  }
  tapFury(s, near.side);
  const hit = stepOnce(s).find((ev) => ev.type === 'kick');
  assert.equal(hit?.type === 'kick' && hit.grade, 'perfect');
  assert.equal(s.tally.kills, 1);
  assert.equal(s.tally.perfects, 1);
});

void test('runs of PERFECT kicks set off the trick their pattern spells', () => {
  assert.deepEqual(kickPerfect(createFury({ seed: 1 }), [1, 1, 1]), [
    'jackhammer',
  ]);
  assert.deepEqual(kickPerfect(createFury({ seed: 1 }), [-1, 1, -1, 1]), [
    'scissor',
  ]);
  assert.deepEqual(kickPerfect(createFury({ seed: 1 }), [-1, -1, 1, 1]), [
    'nado',
  ]);
  const dance = kickPerfect(
    createFury({ seed: 1 }),
    [1, -1, 1, -1, 1, -1, 1, -1],
  );
  assert.deepEqual(dance, ['scissor', 'riverdance']);
});

void test('the tape promises the trick one more kick would fire, and a sloppy kick wipes it', () => {
  const s = createFury({ seed: 1 });
  kickPerfect(s, [1, 1]);
  assert.equal(trickAfter(s.tape, 1), 'jackhammer');
  assert.equal(trickAfter(s.tape, -1), null);
  noteKick(s, 1, 'good');
  assert.deepEqual(s.tape, []);
  assert.equal(s.tally.tricks, 0);
});

void test('a full rage gauge starts a rampage that lasts, and cannot be topped up meanwhile', () => {
  const s = createFury({ seed: 1 });
  stokeRage(s, 0.1);
  assert.equal(rampage(s), false);
  assert.ok(s.meter.rage > 0);
  stokeRage(s, 1);
  assert.equal(rampage(s), true);
  assert.equal(s.meter.rage, 0);
  assert.ok(s.meter.until - s.time >= RAMPAGE_TIME - 0.01);
  assert.ok(RAMPAGE_TIME >= 8, 'a rampage is more than a few seconds');
  stokeRage(s, 0.9);
  assert.equal(s.meter.rage, 0);
});

void test('a level is graded on sharp kicks, staying unhurt and tricks', () => {
  const clean = createFury({ seed: 3 });
  Object.assign(clean.tally, { hits: 20, perfects: 19, tricks: 3 });
  assert.equal(rankFor(levelMarks(clean)), 'S');
  const sloppy = createFury({ seed: 3 });
  Object.assign(sloppy.tally, { hits: 20, perfects: 15, hurts: 2, whiffs: 4 });
  assert.equal(rankFor(levelMarks(sloppy)), 'C');
  assert.ok(levelMarks(clean) > levelMarks(sloppy));
});

void test('every third style point is a hat, up to a crown', () => {
  assert.equal(hatsWorn(0), 0);
  assert.equal(hatsWorn(2), 0);
  assert.equal(hatsWorn(3), 1);
  assert.equal(hatsWorn(999), MAX_HATS);
  const s = createFury({ seed: 3 });
  Object.assign(s.tally, { hits: 20, perfects: 20, tricks: 3 });
  gradeLevel(s);
  const rank = s.events.find((ev) => ev.type === 'rank');
  assert.deepEqual(rank, { type: 'rank', grade: 'S', coins: 15, hat: 0 });
  assert.equal(s.tally.style, 3);
});
