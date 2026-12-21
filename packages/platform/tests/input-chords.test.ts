import assert from 'node:assert/strict';
import test from 'node:test';
import { boundInput, BOX, keyDown, LEGS, press } from './support/input.ts';

const COMBO = {
  ...LEGS,
  mouse: { 0: 'L', 1: 'R' },
  chords: {
    gapMs: 60,
    pairs: [
      ['L', 'R', 'LR'],
      ['R', 'L', 'RL'],
    ],
    release: [['L', 'up']],
    cancel: 'drop',
  },
} as const;

void test('a key and a second finger use the exact press times and keep an ordinary key release separate from a cancellation', () => {
  const { input, seen } = boundInput(COMBO);
  input.keyDown(keyDown('KeyF').event);
  input.pointerDown(press(12, 300, 120, 146), BOX);
  input.keyUp('KeyF', 154);
  input.pointerEnd(12, 155, false);
  input.pointerDown(press(12, 45, 90, 200), BOX);
  input.pointerEnd(12, 202, true);
  input.pointerEnd(12, 203, true);
  assert.deepEqual(seen, [
    '"L" at 100',
    '"LR" at 146',
    '"up" at 154',
    '"L" at 200',
    '"drop" at 202',
  ]);
});

void test('a lifted mouse button leaves the second button free to form a new pair in reverse', () => {
  const { input, seen } = boundInput(COMBO);
  const mouse = (button: number, buttons: number, ms: number) =>
    press(3, 56, 120, ms, { pointerType: 'mouse', button, buttons });
  input.pointerDown(mouse(0, 1, 10), BOX);
  input.pointerMove(mouse(1, 5, 20), () => BOX);
  input.pointerMove(mouse(0, 4, 28), () => BOX);
  input.pointerMove(mouse(0, 5, 34), () => BOX);
  input.pointerMove(mouse(1, 1, 36), () => BOX);
  input.pointerEnd(3, 48);
  assert.deepEqual(seen, [
    '"L" at 10',
    '"LR" at 20',
    '"up" at 28',
    '"RL" at 34',
    '"up" at 48',
  ]);
});

void test('a signed pen or finger id stays independent when a matching mouse button loses capture', () => {
  for (const pointerType of ['pen', 'touch']) {
    const { input, capture, seen } = boundInput({
      ...COMBO,
      mouse: { 5: 'R' },
    });
    input.pointerDown(press(-6, 45, 90, 100, { pointerType }), BOX);
    const mouse = { pointerType: 'mouse', button: 5, buttons: 32 };
    input.pointerDown(press(1, 60, 100, 120, mouse), BOX);
    input.pointerEnd(1, 126, true);
    input.pointerEnd(-6, 130);
    assert.deepEqual(capture.calls, ['take -6', 'take 1']);
    assert.deepEqual(seen, [
      '"L" at 100',
      '"LR" at 120',
      '"drop" at 126',
      '"up" at 130',
    ]);
  }
});

void test('blur and the command key release each clear pending casts without paying on a later lift', () => {
  const { input, seen } = boundInput(COMBO);
  input.keyDown(keyDown('KeyF').event);
  input.clear(121);
  input.keyUp('KeyF', 122);
  input.keyDown(keyDown('KeyF', { timeStamp: 160 }).event);
  input.keyUp('MetaLeft', 163);
  input.keyUp('KeyF', 164);
  assert.deepEqual(seen, [
    '"L" at 100',
    '"drop" at 121',
    '"L" at 160',
    '"drop" at 163',
  ]);
});

void test('an action map rebound under a held finger ignores its old release', () => {
  const { input, seen } = boundInput(COMBO);
  input.pointerDown(press(15, 32, 80, 600), BOX);
  input.bind(COMBO);
  input.keyDown(keyDown('KeyJ', { timeStamp: 614 }).event);
  input.pointerEnd(15, 630);
  assert.deepEqual(seen, ['"L" at 600', '"R" at 614']);
});

void test('a locked key cannot pair with the other hand and needs a fresh down after unlocking', () => {
  let open = false;
  const { input, seen } = boundInput({
    ...COMBO,
    enabled: (action) => action !== 'L' || open,
  });
  input.keyDown(keyDown('KeyF').event);
  input.pointerDown(press(1, 300, 120, 108), BOX);
  input.pointerEnd(1, 110);
  input.pointerDown(press(2, 45, 90, 115), BOX);
  open = true;
  input.keyDown(keyDown('KeyF', { timeStamp: 118 }).event);
  input.pointerEnd(2, 120);
  input.keyUp('KeyF', 126);
  input.keyDown(keyDown('KeyF', { timeStamp: 133 }).event);
  input.pointerDown(press(3, 300, 120, 141), BOX);
  open = false;
  input.keyUp('KeyF', 145);
  assert.deepEqual(seen, [
    '"R" at 108',
    '"L" at 133',
    '"LR" at 141',
    '"up" at 145',
  ]);
});

void test('a 200 ms sequence gap is inclusive and an extra fraction expires before the next real press even within one simulation tick', () => {
  const { input, seen } = boundInput({
    ...COMBO,
    chords: { ...COMBO.chords, roll: true, gapMs: 33, sequenceMs: 200 },
  });
  input.keyDown(keyDown('KeyF', { timeStamp: 100.2 }).event);
  input.keyUp('KeyF', 102);
  input.pointerDown(press(1, 300, 120, 133.2), BOX);
  input.pointerEnd(1, 134, false);
  input.keyDown(keyDown('KeyF', { timeStamp: 333.2 }).event);
  input.keyUp('KeyF', 335);
  input.pointerDown(press(2, 300, 120, 533.21), BOX);
  assert.deepEqual(seen, [
    '"L" at 100.2',
    '"up" at 102',
    '"LR" at 133.2',
    '"L" at 333.2',
    '"up" at 335',
    '"drop" at 533.21',
    '"R" at 533.21',
  ]);
});
