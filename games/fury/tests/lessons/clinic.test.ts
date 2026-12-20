import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTWORK, CHORD_TICKS } from '../../src/sim/footwork';
import { BOOK_HINTS, drillCue } from '../../src/ui/moves/receipt';
import {
  advancePractice,
  earnedSide,
  practicePress,
  MOVE_CALLS,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';
import { fingerings } from '../rhythm/fingering';
import { coverGuide } from '../../src/ui/moves/cover';
import { createFury } from '../../src/sim/sim';
import { powerCount } from '../../src/sim/types/footwork';

const first = FOOTWORK[0] ?? assert.fail('Missing first move');
const idle: PracticeTurn = { mode: 'ready' };

void test('opening each earned page hints only its own technique and lights its own starting buttons', () => {
  assert.equal(BOOK_HINTS[first.code], 'HOOF twice. POWER, then SPECIAL.');
  for (const [i, figure] of FOOTWORK.entries()) {
    const key = figure.notes[0]?.key ?? assert.fail('Missing opener');
    const cue = drillCue(figure, idle);
    assert.equal(cue.key, key);
    assert.equal(cue.slot, 0);
    assert.equal(cue.prompt, 'Tap ' + MOVE_CALLS[key].name);
    assert.equal(
      Boolean(BOOK_HINTS[figure.code]),
      [0, 1, 2, 3, 6, 8].includes(i),
    );
  }
});

void test('the drill highlights the opener on every result, including a miss halfway through the move and a timeout', () => {
  const cues = (turn: PracticeTurn) => drillCue(first, turn);
  const one = practicePress(first, idle, { key: 'L', tick: 1 });
  const two = practicePress(first, one, { key: 'L', tick: 15 });
  assert.deepEqual(cues(idle), { slot: 0, key: 'L', prompt: 'Tap HOOF' });
  assert.deepEqual(cues(one), { slot: 1, key: 'L', prompt: 'Tap HOOF again' });
  assert.deepEqual(cues(two), { slot: 2, key: 'P', prompt: 'Tap POWER' });
  const wrong = practicePress(first, two, { key: 'R', tick: 28 });
  const late = advancePractice(first, two, 58);
  for (const result of [wrong, late]) {
    assert.deepEqual(cues(result), {
      slot: 0,
      key: 'L',
      prompt: 'Start with HOOF',
    });
    assert.deepEqual(
      cues(practicePress(first, result, { key: 'L', tick: 60 })),
      cues(one),
    );
  }
  const power = practicePress(first, two, { key: 'P', tick: 40 });
  const pending = practicePress(first, power, { key: 'S', tick: 55 });
  assert.deepEqual(cues(pending), cues(power));
  const won = advancePractice(first, pending, 55 + CHORD_TICKS);
  assert.deepEqual(cues(won), { slot: 0, key: 'L', prompt: 'Nailed it!' });
});

void test('all paired openers light both pads on a win or miss and the first new thumb starts a complete rep in either order', () => {
  let pairs = 0;
  for (const figure of FOOTWORK) {
    const pair = figure.notes[0]?.key;
    if (!pair || pair.length !== 2) continue;
    pairs++;
    let round = practicePress(figure, idle, { key: 'S', tick: 1 });
    for (const [index, order] of fingerings(figure).entries()) {
      assert.equal(drillCue(figure, round).key, pair);
      const row = order.map((edge) => ({
        ...edge,
        tick: 2 + 300 * index + edge.tick,
      }));
      for (const [i, edge] of row.entries()) {
        round = practicePress(figure, round, edge);
        if (i === 0) assert.equal(drillCue(figure, round).key, row[1]?.key);
        if (i === 1) assert.equal(drillCue(figure, round).slot, 1);
      }
      const last = row.at(-1) ?? assert.fail('Missing final down');
      round = advancePractice(figure, round, last.tick + CHORD_TICKS);
      assert.equal(earnedSide(figure, round), figure.side);
    }
  }
  assert.equal(pairs, 10);
});

void test('a fresh suggestion near the end of the earned book never recommends a secret or a resting command', () => {
  const s = createFury({ seed: 11 });
  s.stop = 48;
  const count = powerCount(s.seed, s.stop);
  assert.equal(count, 7);
  s.tally.recent = FOOTWORK.slice(3, count).map((move) => move.code);
  s.meter.resting = [{ code: 'LLRR.LL', ticks: 100 }];
  const guide = coverGuide(s);
  assert.equal(guide?.rows.length, count);
  assert.equal(guide?.at, 1);
  assert.equal(guide?.tip, 'Fresh #02 in Moves. Repeats give less cover.');
});
