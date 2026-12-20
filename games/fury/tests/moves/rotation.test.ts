import assert from 'node:assert/strict';
import test from 'node:test';
import { TITLE_TRACK, trackBeat } from '../../src/sim/chart/music';
import { FOOTWORK, type FootFigure } from '../../src/sim/footwork';
import {
  advancePractice,
  earnedSide,
  finishPractice,
  MOVE_CALLS,
  moveStrip,
  moveTargets,
  PracticeFingers,
  practicePress,
  practicePrompt,
  practiceTick,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';
import { practiceStep } from '../../src/ui/moves/rotation';

function take(figure: FootFigure, delay = 1, slow = false) {
  const hands = new PracticeFingers();
  const beat = trackBeat(TITLE_TRACK, 1) * (slow ? 2 : 1);
  let turn: PracticeTurn = { mode: 'ready' };
  for (const { key, slot } of figure.notes) {
    const pads = [...MOVE_CALLS[key].pads].reverse();
    const frame = Math.round(slot * beat * 15);
    for (const [part, pad] of pads.entries()) {
      const ms = (frame + part * delay) * (1000 / 30);
      turn = advancePractice(figure, turn, practiceTick(ms), beat);
      const edge = hands.down(pad, pad, ms, beat) ?? assert.fail('Held pad');
      turn = practicePress(figure, turn, edge);
    }
    for (const pad of pads) if (hands.up(pad)) turn = finishPractice(turn);
  }
  return turn;
}

void test('the practice set loops from the two doubles through a rest, a pair, lift and repeat and a pair before a rest', () => {
  let at = 0;
  const taught: string[] = [];
  for (const number of [1, 2, 7, 4, 3, 9]) {
    const figure = FOOTWORK[at] ?? assert.fail('Missing move');
    const step = practiceStep(figure) ?? assert.fail('Missing lesson');
    assert.equal(at + 1, number);
    taught.push(
      moveStrip(figure)
        .map(({ key }) => key)
        .join(' '),
    );
    const quick = take(figure);
    assert.equal(earnedSide(figure, quick), figure.side);
    assert.equal(
      practicePrompt(figure, quick),
      'Nailed it! Same rhythm, any song.',
    );
    assert.equal(earnedSide(figure, take(figure, 1, true)), figure.side);
    at = step.next;
  }
  assert.equal(at, 0);
  assert.deepEqual(taught, [
    'L L P S',
    'R R P S',
    'L R R L - P R S',
    'L L P R - LR P S',
    'L L P R P R SP S',
    'R L P LR - P L S',
  ]);
  assert.equal(FOOTWORK.filter(practiceStep).length, 6);
});

void test('the short path describes both left attacks and the rest on box five even if opened from All 50', () => {
  const [first, second] = FOOTWORK;
  if (!first || !second) assert.fail('Missing starters');
  assert.deepEqual(
    [first, second].map((figure) => moveTargets(figure).label),
    ['Up to 3 left', 'Up to 3 left'],
  );
  const egg = FOOTWORK[6] ?? assert.fail('Missing Eggsecution');
  const guide = practiceStep(egg);
  assert.match(guide?.cue ?? '', /Rest on 5.*POWER on 6/);
  assert.equal(guide?.name, 'Hung Jury');
});

void test('a 30 Hz pair separated by three draws keeps the missing partner on the slip until the next take', () => {
  for (const number of [4, 3, 9]) {
    const figure = FOOTWORK[number - 1] ?? assert.fail('Missing move');
    const miss = take(figure, 3);
    assert.equal(earnedSide(figure, miss), null);
    assert.match(practicePrompt(figure, miss), /too late.*together/);
    assert.equal(earnedSide(figure, take(figure)), figure.side);
  }
});
