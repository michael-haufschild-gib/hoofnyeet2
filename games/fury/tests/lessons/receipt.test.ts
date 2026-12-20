import assert from 'node:assert/strict';
import test from 'node:test';
import { FACTORY_KEYS } from '../../src/save/keyboard';
import { FOOTWORK, type FootPad } from '../../src/sim/footwork';
import { STEP } from '../../src/sim/tuning';
import {
  BOOK_HINTS,
  drillAdvice,
  drillCue,
  moveReceipt,
} from '../../src/ui/moves/receipt';
import {
  earnedSide,
  advancePractice,
  PracticeFingers,
  practicePress,
  practicePrompt,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';

const idle = { mode: 'ready' } as const;
function move(n: number) {
  return FOOTWORK[n - 1] ?? assert.fail('Missing printed score');
}

type Tap = readonly [number, FootPad, boolean?];

function attempt(n: number, taps: readonly Tap[]) {
  const figure = move(n);
  const fingers = new PracticeFingers();
  let round: PracticeTurn = idle;
  let held: FootPad | undefined;
  for (const [tick, key, hold] of taps) {
    const stamp = fingers.down(key, key, tick * STEP * 1000);
    if (!stamp) assert.fail('Held pad');
    round = practicePress(figure, round, stamp);
    if (held) fingers.up(held);
    held = hold ? key : undefined;
    if (!hold) fingers.up(key);
  }
  round = advancePractice(figure, round, (taps.at(-1)?.[0] ?? 0) + 4);
  return {
    round,
    text: moveReceipt(figure, round, 'touch'),
    side: earnedSide(figure, round),
  };
}

void test('a phone introduces all fifty recipes as ordered boxes without demanding pauses', () => {
  for (let n = 1; n <= 50; n++)
    assert.equal(
      moveReceipt(move(n), idle, 'touch'),
      'One box at a time. Tap pairs together.',
    );
});

const opening: Tap[] = [
  [0, 'L'],
  [24, 'L'],
  [37, 'P'],
];
const finish: Tap[] = [
  [71, 'L'],
  [93, 'P'],
  [101, 'S'],
];

void test('both orders of a quickly released thumb pair count on the fourth box without waiting', () => {
  for (const [first, second] of [
    ['P', 'R'],
    ['R', 'P'],
  ] as const) {
    for (const hold of [true, false]) {
      const fixed = attempt(5, [
        ...opening,
        [51, first, hold],
        [54, second],
        ...finish,
      ]);
      assert.equal(fixed.side, move(5).side);
      assert.equal(fixed.text, 'Nailed it!');
    }
  }
});

void test('a split pair past 33 ms names the limit even when both downs land within four simulation ticks', () => {
  const left = attempt(5, [...opening, [51, 'P'], [55, 'R']]);
  const right = attempt(5, [...opening, [51, 'R'], [55, 'P']]);
  assert.equal(left.text, 'Box 4 · Press both within 33 ms.');
  assert.equal(right.text, left.text);
  assert.equal(left.side, null);
  assert.equal(right.side, null);
});

void test('a late change from HOOF to POWER gets a lift cue without changing the keyboard verdict', () => {
  const late = attempt(5, [
    ...opening,
    [51, 'P', true],
    [54, 'R'],
    [71, 'L'],
    [114, 'P'],
  ]);
  assert.equal(late.text, 'Box 6 late. Lift HOOF for POWER.');
  assert.equal(late.side, null);
  assert.equal(
    moveReceipt(move(5), late.round, FACTORY_KEYS),
    'Box 6 · POWER too late.',
  );
});

void test('the six book hints, award and Watch stay outside the drill and the wrong-button verdict names the actual tap', () => {
  for (const n of [1, 2, 7, 4, 3, 9]) {
    const figure = move(n);
    const guide = BOOK_HINTS[figure.code] ?? assert.fail('Missing cue');
    assert.equal(moveReceipt(figure, idle, 'touch', guide), guide);
    assert.equal(
      drillAdvice(figure, idle, 'touch'),
      n === 1 || n === 2 || n === 7
        ? '350 ms to next tap'
        : '350 ms to next tap · Pairs within 33 ms',
    );
  }
  const move50 = move(50);
  assert.equal(moveReceipt(move50, idle, 'touch', 'New ticket'), 'New ticket');
  const demo = { mode: 'watch', slot: 3, start: 0 } as const;
  assert.equal(
    moveReceipt(move50, demo, 'touch'),
    practicePrompt(move50, demo),
  );
  const fail = attempt(50, [[0, 'R']]);
  assert.equal(fail.text, 'Box 1 · You pressed YEET.');
  assert.equal(drillCue(move50, fail.round).prompt, 'Start with POWER');
});

void test('a split pair three frames apart asks for simultaneous taps even if the first pad has lifted', () => {
  const slow = attempt(5, [...opening, [51, 'P'], [63, 'R']]);
  assert.equal(slow.text, 'Box 4 · Press both within 33 ms.');
});
