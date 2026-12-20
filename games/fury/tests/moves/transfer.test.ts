import assert from 'node:assert/strict';
import test from 'node:test';
import { TITLE_TRACK, trackBeat } from '../../src/sim/chart/music';
import {
  FOOTWORK,
  stampFootwork,
  type FootPress,
} from '../../src/sim/footwork';
import { STEP } from '../../src/sim/tuning';
import {
  earnedSide,
  finishPractice,
  MOVE_CALLS,
  moveStrip,
  PracticeFingers,
  practicePress,
  practicePrompt,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';

const title = trackBeat(TITLE_TRACK, 1);
const anySong = 'Nailed it! Same rhythm, any song.';

function rehearsal(index: number, stamps: readonly number[], pace = title) {
  const figure = FOOTWORK[index];
  if (!figure) assert.fail('Missing routine');
  const hands = new PracticeFingers();
  let turn: PracticeTurn = { mode: 'ready' };
  const inputs: FootPress[] = [];
  for (const [slot, box] of moveStrip(figure).entries()) {
    const keys = [...MOVE_CALLS[box.key].pads].reverse();
    const step = Math.ceil((slot * pace) / (8 * STEP)) * 4;
    for (const [offset, key] of keys.entries()) {
      const tick = stamps[inputs.length] ?? step + 4 * offset;
      const edge = hands.down(key, key, tick * STEP * 1000, pace);
      if (!edge) assert.fail('Duplicate down');
      inputs.push(edge);
      turn = practicePress(figure, turn, edge);
    }
    for (const key of keys) hands.up(key);
  }
  const won = finishPractice(turn);
  assert.equal(earnedSide(figure, won), figure.side);
  const saved = structuredClone(inputs);
  const slip = practicePrompt(figure, won);
  assert.deepEqual(inputs, saved);
  return { slip, inputs, figure };
}

function onStage(taps: readonly FootPress[], bpm: number) {
  const tape: FootPress[] = [];
  let result;
  for (const edge of taps)
    result = stampFootwork(tape, { ...edge, beat: 60 / bpm });
  return result;
}

void test('both winners keep the starter show but the fifth tick off beat prompts an earlier or later third tap', () => {
  for (const index of [0, 1]) {
    const power = (gap: number) => rehearsal(index, [0, 23, 45 + gap, 68]);
    const early = power(-5);
    assert.equal(onStage(early.inputs, 124.2), undefined);
    assert.equal(early.slip, 'Nailed it! Tap box 3 later for more songs.');
    assert.equal(power(5).slip, 'Nailed it! Tap box 3 earlier for more songs.');
    assert.equal(power(-4).slip, anySong);
    assert.equal(power(4).slip, anySong);
    assert.equal(
      rehearsal(index, [0, 18, 45, 72]).slip,
      'Nailed it! Tap box 2 later for more songs.',
    );
    assert.equal(onStage(power(0).inputs, 124.2), early.figure);
  }
});

void test('Holy Guacamolar rewards the title win and points to the late lead-in that missed a slower fight', () => {
  const run = (kick: number) =>
    rehearsal(8, [0, 17, 41, 66, 69, 117, kick, 153]);
  const late = run(141);
  assert.equal(onStage(late.inputs, 147.378), undefined);
  assert.equal(late.slip, 'Nailed it! Tap box 7 earlier for more songs.');
  const fixed = run(135);
  assert.equal(onStage(fixed.inputs, 147.378), fixed.figure);
  assert.equal(fixed.slip, anySong);
});

void test('all fifty title wins on a 30 Hz display earn the tour receipt while song and slow takes keep the local win', () => {
  for (const [index] of FOOTWORK.entries())
    assert.equal(rehearsal(index, []).slip, anySong);
  for (const pace of [title * 2, 60 / 144])
    assert.equal(
      rehearsal(0, [], pace).slip,
      'Nailed it! Your move, both feet and all.',
    );
});
