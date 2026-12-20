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
  advancePractice,
  earnedSide,
  finishPractice,
  MOVE_CALLS,
  moveStrip,
  PracticeFingers,
  practicePress,
  practicePrompt,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';
import { practiceTempo } from '../../src/ui/moves/rotation';

const title = trackBeat(TITLE_TRACK, 1);
const anySong = 'Nailed it! Same rhythm, any song.';

function rehearsal(
  index: number,
  stamps: readonly number[],
  pace = title,
  stageBeat?: number,
) {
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
  const slip = practicePrompt(figure, won, stageBeat);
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

void test('pausing at 219.648 BPM defaults to the transferable title take and offers the song and both slow counts', () => {
  const song = trackBeat('candy', 1.04 * 1.2 * 1.1);
  const titleTake = practiceTempo(song, 'Title', false);
  assert.equal(titleTake.beat, title);
  assert.equal(titleTake.source, 'Title');
  const take = rehearsal(8, [0, 24, 48, 68, 72, 112, 136, 160], titleTake.beat);
  assert.equal(take.slip, anySong);
  assert.equal(onStage(take.inputs, 219.648), take.figure);
  const songTake = practiceTempo(song, 'Song', false);
  assert.equal(songTake.beat, song);
  assert.equal(songTake.source, 'Song');
  const quicker = rehearsal(8, [], songTake.beat);
  assert.equal(onStage(quicker.inputs, 219.648), take.figure);
  assert.equal(practiceTempo(title, 'Title', false).source, undefined);
  const watch = { mode: 'watch', start: 0, slot: 0 } as const;
  const slowTitle = practiceTempo(song, 'Title', true);
  const slowSong = practiceTempo(song, 'Song', true);
  assert.equal(slowTitle.beat, title * 2);
  assert.equal(slowSong.beat, song * 2);
  const passes = [titleTake, songTake, slowTitle, slowSong].map(({ beat }) =>
    advancePractice(take.figure, watch, 40, beat),
  );
  assert.deepEqual(
    passes.map((turn) => 'slot' in turn && turn.slot),
    [1, 2, 0, 1],
  );
});

void test('fast song rehearsal rotates to three even boxes per two beats and back to the transferable title count', () => {
  for (const bpm of [172.2, 174, 182.7, 198, 208.8, 219.648]) {
    const song = 60 / bpm;
    assert.equal(practiceTempo(song, 'Title', false).next, 'Song');
    const second = practiceTempo(song, 'Song', false);
    assert.equal(second.next, 'Three');
    const third = practiceTempo(song, second.next, false);
    assert.equal(third.fast, true);
    assert.equal(third.next, 'Title');
    assert.equal(third.displayBeat, song);
    const slow = practiceTempo(song, 'Three', true);
    assert.equal(slow.beat, third.beat * 2);
    assert.equal(slow.displayBeat, song * 2);
    assert.ok(Math.abs((3 * third.beat) / 2 - 2 * song) < 1e-8);
    for (const [index] of FOOTWORK.entries()) {
      const take = rehearsal(index, [], third.beat);
      assert.equal(
        onStage(take.inputs, bpm),
        take.figure,
        [index, bpm].join('/'),
      );
    }
  }
  const slower = practiceTempo(60 / 172, 'Song', false);
  assert.equal(slower.fast, false);
  assert.equal(slower.next, 'Title');
});

void test('a three-count rehearsal checks the real paused clock before promising that a win will travel', () => {
  const song = 60 / 174;
  const fast = practiceTempo(song, 'Three', false);
  const winner = rehearsal(1, [0, 28, 56, 84], fast.beat, song);
  assert.equal(winner.slip, 'Nailed it! Three boxes per two beats.');
  assert.equal(onStage(winner.inputs, 174), winner.figure);
  const late = rehearsal(1, [0, 28, 64, 84], fast.beat, song);
  assert.equal(onStage(late.inputs, 174), undefined);
  assert.equal(late.slip, 'Nailed it! Tap box 3 earlier for this song.');
  const slow = practiceTempo(song, 'Three', true);
  assert.equal(
    rehearsal(0, [], slow.beat).slip,
    'Nailed it! Your move, both feet and all.',
  );
});
