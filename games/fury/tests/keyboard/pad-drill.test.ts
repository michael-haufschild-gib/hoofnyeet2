import assert from 'node:assert/strict';
import test from 'node:test';
import { FakePlatform } from '../../../../packages/testkit/src/index';
import { bindPracticePad, FURY_INPUT, wireFuryPad } from '../../src/input';
import { FOOTWORK } from '../../src/sim/footwork';
import {
  advancePractice,
  PracticeFingers,
  practicePending,
  practicePress,
  practiceTick,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';

function room(page: number) {
  const figure = FOOTWORK[page - 1];
  if (!figure) throw new Error('Unknown page');
  const { input } = new FakePlatform();
  const hands = new PracticeFingers();
  const strokes: unknown[] = [];
  const fight: unknown[] = [];
  const menu: string[] = [];
  const dialog = {
    classList: { contains: () => false },
    querySelector: () => ({ click: () => menu.push('Back') }),
  };
  const root = {
    isConnected: true,
    dataset: {},
    ownerDocument: { querySelector: (): object => root },
    querySelectorAll: () => [dialog],
  };
  let take: PracticeTurn = { mode: 'ready' };
  input.bind(FURY_INPUT);
  input.onAction((action) => fight.push(action));
  wireFuryPad(input, root as unknown as HTMLElement);
  bindPracticePad(
    dialog as unknown as HTMLDialogElement,
    (key, phase, contact, ms) => {
      if (phase === 'up') {
        if (hands.up(contact)) strokes.push('lift');
      } else if (phase === 'cancel') {
        if (hands.cancel(contact)) {
          strokes.push('cancel');
          if (practicePending(take)) take = { mode: 'ready' };
        }
      } else {
        const note = hands.down(contact, key, ms, 'pad');
        if (!note) return;
        strokes.push([(note.held ?? '') + key, ms]);
        take = practicePress(figure, take, note);
        if (
          take.mode === 'play' &&
          take.call.kind === 'next' &&
          take.tape.length === 1
        )
          hands.restart(contact, key, ms);
      }
    },
  );
  const frame = (ms: number) => {
    take = advancePractice(figure, take, practiceTick(ms));
    return take.mode === 'play' ? take.call.kind : take.mode;
  };
  function tap(button: number, ms: number) {
    input.samplePad([button], ms);
    input.samplePad([], ms + 10);
  }
  return { input, frame, tap, strokes, fight, menu };
}

void test('Practice inherits confirm and Start without a false note and takes a fresh shoulder on the same poll', () => {
  const { input, frame, tap, strokes, fight, menu } = room(1);
  input.handoffPad([0, 9]);
  input.samplePad([0, 9, 4], 100);
  input.samplePad([], 110);
  tap(4, 200);
  tap(6, 300);
  tap(0, 400);
  assert.deepEqual(strokes.filter(Array.isArray), [
    ['L', 100],
    ['L', 200],
    ['P', 300],
    ['S', 400],
  ]);
  assert.equal(frame(450), 'complete');
  assert.deepEqual(fight, []);
  assert.deepEqual(menu, []);
});

void test('Practice page four uses the shoulder sample gap in either order across two display frames', () => {
  for (const [first, second, pair] of [
    [4, 5, 'LR'],
    [5, 4, 'RL'],
  ] as const) {
    for (const gap of [31, 33, 34]) {
      const { input, frame, tap, strokes, fight } = room(4);
      tap(4, 100);
      tap(4, 200);
      tap(6, 300);
      tap(5, 400);
      input.samplePad([first], 495);
      assert.equal(frame(500), 'next');
      input.samplePad([first, second], 495 + gap);
      assert.equal(frame(500 + 100 / 3), gap <= 33 ? 'next' : 'wrong');
      assert.deepEqual(strokes.slice(4), [
        [pair[0], 495],
        [gap <= 33 ? pair : pair[1], 495 + gap],
      ]);
      input.samplePad([], 545);
      tap(6, 600);
      tap(0, 700);
      assert.equal(frame(760), gap <= 33 ? 'complete' : 'wrong');
      assert.deepEqual(fight, []);
    }
  }
});

void test('Practice accepts 350 ms between downs and rejects 351 even when both finish on the same simulation tick', () => {
  for (const gap of [350, 351]) {
    const { tap, frame, strokes } = room(1);
    tap(4, 95);
    tap(4, 195);
    tap(6, 195 + gap);
    assert.equal(frame(558), gap === 350 ? 'next' : 'late');
    assert.deepEqual(strokes[2], ['P', 195 + gap]);
  }
});

void test('losing a held A cancels only the pending Practice verdict and preserves an earned show', () => {
  for (const settled of [false, true]) {
    const { tap, frame, input, strokes, fight } = room(1);
    tap(4, 100);
    tap(4, 200);
    tap(6, 300);
    input.samplePad([0], 400);
    assert.equal(frame(405), 'solo');
    if (settled) assert.equal(frame(450), 'complete');
    input.samplePad(null, settled ? 456 : 410);
    assert.equal(frame(480), settled ? 'complete' : 'ready');
    assert.equal(strokes.at(-1), 'cancel');
    tap(4, 500);
    assert.equal(frame(516), 'next');
    assert.deepEqual(fight, []);
  }
});

void test('both pad sources keep their own holds, Start consumes its sample and B exits before any new strike', () => {
  const { input, strokes, fight, menu } = room(1);
  input.samplePad([0], 100);
  input.samplePad([0], 105, 1);
  input.samplePad([], 110);
  input.samplePad([], 115, 1);
  input.samplePad([4], 200);
  input.samplePad([9, 5], 220);
  input.samplePad([], 230);
  input.samplePad([4], 300);
  input.samplePad([1, 6], 305, 1);
  assert.deepEqual(strokes, [
    ['S', 100],
    ['S', 105],
    'lift',
    ['L', 200],
    ['L', 300],
  ]);
  assert.deepEqual(menu, ['Back']);
  assert.deepEqual(fight, []);
});

void test('Practice skips only exact key and pad mirrors in both orders and keeps fresh taps on restart', () => {
  for (const first of ['key', 'pad'] as const) {
    const second = first === 'key' ? 'pad' : 'key';
    const hands = new PracticeFingers();
    assert.equal(hands.down(first, 'L', 125, first)?.key, 'L');
    hands.restart(first, 'L', 125);
    assert.equal(hands.down(second, 'L', 125, second), null);
    hands.up(second);
    assert.equal(hands.down(second, 'R', 125, second)?.held, 'L');
    hands.up(first);
    hands.up(second);
    assert.equal(hands.down(second, 'L', 125, second)?.key, 'L');
    hands.up(second);
    assert.equal(hands.down(second, 'L', 125, second)?.key, 'L');
    hands.up(second);
    assert.equal(hands.down(first, 'L', 126, first)?.key, 'L');
    assert.equal(hands.down('mouse0', 'L', 126)?.key, 'L');
    hands.clear();
    assert.equal(hands.down(second, 'L', 126, second)?.key, 'L');
  }
});
