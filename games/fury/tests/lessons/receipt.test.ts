import assert from 'node:assert/strict';
import test from 'node:test';
import { FACTORY_KEYS } from '../../src/save/keyboard';
import { TITLE_TRACK, trackBeat } from '../../src/sim/chart/music';
import { FOOTWORK, type FootPad } from '../../src/sim/footwork';
import { STEP } from '../../src/sim/tuning';
import { moveReceipt } from '../../src/ui/moves/receipt';
import {
  earnedSide,
  finishPractice,
  PracticeFingers,
  practicePress,
  practicePrompt,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';
import { practiceStep } from '../../src/ui/moves/rotation';

const idle = { mode: 'ready' } as const;
const title = trackBeat(TITLE_TRACK, 1);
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
    const stamp = fingers.down(key, key, tick * STEP * 1000, title);
    if (!stamp) assert.fail('Held pad');
    round = practicePress(figure, round, stamp);
    if (held) fingers.up(held);
    held = hold ? key : undefined;
    if (!hold && fingers.up(key)) round = finishPractice(round);
  }
  return {
    round,
    text: moveReceipt(figure, round, 'touch'),
    side: earnedSide(figure, round),
  };
}

void test('a phone previews the first rest between named taps or pairs in each longer score', () => {
  const preview = (n: number) => moveReceipt(move(n), idle, 'touch');
  assert.equal(preview(5), 'POWER on 3. Lift for 4. Pair on 5.');
  assert.equal(preview(14), 'POWER on 2. Lift for 3. YEET on 4.');
  assert.equal(preview(30), 'Pair on 1. Lift for 2. YEET on 3.');
  assert.equal(preview(45), 'Pair on 3. Lift for 4. Pair on 5.');
  assert.equal(preview(50), 'Pair on 3. Lift for 4. Pair on 5.');
});

const opening: Tap[] = [
  [0, 'L'],
  [24, 'L'],
  [56, 'P'],
];

void test('a thumb landing one frame early after a late POWER names the empty box and its following pair', () => {
  const rushed = attempt(5, [...opening, [84, 'P']]);
  assert.equal(rushed.text, 'Box 5 early. Rest on 4, then tap both.');
  assert.equal(rushed.side, null);
  const fixed = attempt(5, [
    ...opening,
    [88, 'P', true],
    [92, 'R'],
    [120, 'L'],
    [152, 'P'],
    [160, 'S'],
  ]);
  assert.equal(fixed.side, move(5).side);
  assert.match(fixed.text, /Nailed it/);
});

void test('lifting the first pad before the second names which finger to hold in either order', () => {
  const left = attempt(5, [...opening, [88, 'P'], [92, 'R']]);
  const right = attempt(5, [...opening, [88, 'R'], [92, 'P']]);
  assert.equal(left.text, 'Box 5 · Hold POWER until YEET lands.');
  assert.equal(right.text, 'Box 5 · Hold YEET until POWER lands.');
  assert.equal(left.side, null);
  assert.equal(right.side, null);
});

void test('a late change from HOOF to POWER gets a lift cue without changing the keyboard verdict', () => {
  const late = attempt(5, [
    ...opening,
    [92, 'P', true],
    [96, 'R'],
    [124, 'L'],
    [156, 'P'],
  ]);
  assert.equal(late.text, 'Box 7 late. Lift HOOF for POWER.');
  assert.equal(late.side, null);
  assert.equal(
    moveReceipt(move(5), late.round, FACTORY_KEYS),
    'Box 7 · POWER too late.',
  );
});

void test('the six authored acts, award, Watch and wrong-button verdict keep their existing words', () => {
  for (const n of [1, 2, 7, 4, 3, 9]) {
    const figure = move(n);
    const guide = practiceStep(figure, 50) ?? assert.fail('Missing cue');
    assert.equal(moveReceipt(figure, idle, 'touch', guide.cue), guide.cue);
    assert.equal(
      moveReceipt(figure, idle, 'touch', guide.invite),
      guide.invite,
    );
  }
  const move50 = move(50);
  assert.equal(moveReceipt(move50, idle, 'touch', 'New ticket'), 'New ticket');
  const demo = { mode: 'watch', slot: 3, start: 0 } as const;
  assert.equal(
    moveReceipt(move50, demo, 'touch'),
    practicePrompt(move50, demo),
  );
  assert.equal(
    attempt(50, [[0, 'R']]).text,
    'Box 1 · POWER needed. You pressed YEET.',
  );
});

void test('a split pair three frames apart asks for simultaneous taps even if the first pad has lifted', () => {
  const slow = attempt(5, [...opening, [88, 'P'], [100, 'R']]);
  assert.match(slow.text, /together/);
});
