import assert from 'node:assert/strict';
import test from 'node:test';
import { boundInput, elementLike, keyDown } from './support/input.ts';

void test('a mapped key presses its action once with the event timeStamp and keeps the browser from scrolling', () => {
  const { input, seen } = boundInput();
  const down = keyDown('KeyF', { timeStamp: 1234.25 });
  input.keyDown(down.event);
  assert.deepEqual(seen, ['"L" at 1234.25']);
  assert.equal(down.state.prevented, true);
});

void test('key repeats never press, flagged as repeat or not, until the key comes up and goes down again', () => {
  const { input, seen } = boundInput();
  input.keyDown(keyDown('KeyJ', { timeStamp: 10 }).event);
  const flagged = keyDown('KeyJ', { repeat: true, timeStamp: 40 });
  input.keyDown(flagged.event);
  input.keyDown(keyDown('KeyJ', { timeStamp: 70 }).event);
  input.keyUp('KeyJ');
  input.keyDown(keyDown('KeyJ', { timeStamp: 90 }).event);
  assert.deepEqual(seen, ['"R" at 10', '"R" at 90']);
  assert.equal(flagged.state.prevented, true);
});

void test('two keys for the same action and two legs held together each press on their own keydown', () => {
  const { input, seen } = boundInput();
  input.keyDown(keyDown('KeyF', { timeStamp: 1 }).event);
  input.keyDown(keyDown('ArrowLeft', { timeStamp: 2 }).event);
  input.keyDown(keyDown('KeyJ', { timeStamp: 3 }).event);
  input.keyDown(keyDown('ArrowRight', { timeStamp: 4 }).event);
  assert.deepEqual(seen, ['"L" at 1', '"L" at 2', '"R" at 3', '"R" at 4']);
});

void test('clear(), as at blur, lets a key whose keyup was lost press again on its next keydown', () => {
  const { input, seen } = boundInput();
  input.keyDown(keyDown('KeyF', { timeStamp: 1 }).event);
  input.clear();
  input.keyDown(keyDown('KeyF', { timeStamp: 2 }).event);
  assert.deepEqual(seen, ['"L" at 1', '"L" at 2']);
});

void test('a flagged repeat of a key still down after clear(), as when focus comes back, presses nothing, and the key presses on its next keydown after keyup', () => {
  const { input, seen } = boundInput();
  input.keyDown(keyDown('KeyF', { timeStamp: 1 }).event);
  input.clear();
  const flagged = keyDown('KeyF', { repeat: true, timeStamp: 2 });
  input.keyDown(flagged.event);
  input.keyUp('KeyF');
  input.keyDown(keyDown('KeyF', { timeStamp: 3 }).event);
  assert.deepEqual(seen, ['"L" at 1', '"L" at 3']);
  assert.equal(flagged.state.prevented, true);
});

void test('a key released while Cmd is down, whose keyup macOS never sends, presses again once either Cmd key comes up', () => {
  const { input, seen } = boundInput();
  input.keyDown(keyDown('KeyF', { timeStamp: 1 }).event);
  input.keyDown(keyDown('MetaLeft', { metaKey: true, timeStamp: 2 }).event);
  input.keyUp('MetaLeft');
  input.keyDown(keyDown('KeyF', { timeStamp: 3 }).event);
  input.keyDown(keyDown('MetaRight', { metaKey: true, timeStamp: 4 }).event);
  input.keyUp('MetaRight');
  input.keyDown(keyDown('KeyF', { timeStamp: 5 }).event);
  input.keyUp('ShiftLeft');
  input.keyDown(keyDown('KeyF', { timeStamp: 6 }).event);
  assert.deepEqual(seen, ['"L" at 1', '"L" at 3', '"L" at 5']);
});

void test('Ctrl, Meta and Alt chords, composing keys and keys a handler already took pass untouched and press nothing', () => {
  const { input, seen } = boundInput();
  const passed = [
    keyDown('KeyF', { ctrlKey: true }),
    keyDown('KeyF', { metaKey: true }),
    keyDown('KeyJ', { altKey: true }),
    keyDown('KeyJ', { isComposing: true }),
    keyDown('KeyF', { defaultPrevented: true }),
  ];
  for (const { event } of passed) input.keyDown(event);
  assert.deepEqual(seen, []);
  assert.deepEqual(
    passed.map(({ state }) => state.prevented),
    [false, false, false, false, false],
  );
});

void test('a focused text field takes every key, and a focused button takes only Enter and Space', () => {
  const { input, seen } = boundInput({ keys: { KeyF: 'L', Space: 'jump' } });
  const field = elementLike('textarea');
  const button = elementLike('button');
  input.keyDown(keyDown('KeyF', { target: field, timeStamp: 1 }).event);
  input.keyDown(keyDown('Space', { target: button, timeStamp: 2 }).event);
  input.keyDown(keyDown('KeyF', { target: button, timeStamp: 3 }).event);
  assert.deepEqual(seen, ['"L" at 3']);
});

void test('a pause key pauses once per press, repeats aside, and unmapped keys neither press nor prevent the default', () => {
  const { input, seen } = boundInput();
  input.keyDown(keyDown('Escape').event);
  input.keyDown(keyDown('Escape', { repeat: true }).event);
  input.keyUp('Escape');
  input.keyDown(keyDown('KeyP').event);
  const other = keyDown('KeyQ');
  input.keyDown(other.event);
  assert.deepEqual(seen, ['pause', 'pause']);
  assert.equal(other.state.prevented, false);
});

void test('before any map is bound, and after binding an empty one, no key presses or pauses', () => {
  const { input, seen } = boundInput({});
  input.keyDown(keyDown('KeyF').event);
  input.keyDown(keyDown('Escape').event);
  assert.deepEqual(seen, []);
});

void test('binding a new map replaces the keys of the one before it at once', () => {
  const { input, seen } = boundInput();
  input.bind({ keys: { KeyA: 'left' } });
  input.keyDown(keyDown('KeyF', { timeStamp: 1 }).event);
  input.keyDown(keyDown('KeyA', { timeStamp: 2 }).event);
  assert.deepEqual(seen, ['"left" at 2']);
});

void test('gestures reach their listeners in order and mark the page as activated for haptics', () => {
  const { input, seen } = boundInput();
  assert.equal(input.activated, false);
  input.gesture('keydown');
  input.gesture('touchend');
  assert.deepEqual(seen, ['gesture keydown', 'gesture touchend']);
  assert.equal(input.activated, true);
});

void test('arrows scroll a marked region and its buttons until release, even after focus moves to play', () => {
  const { input, seen } = boundInput({
    keys: { ArrowUp: 'S', ArrowLeft: 'L' },
  });
  const scroll = new EventTarget();
  const target = Object.assign(new EventTarget(), {
    closest(selector: string) {
      return selector === '[data-kiln-arrows]' ? scroll : null;
    },
  });
  const down = keyDown('ArrowUp', { target });
  const repeated = keyDown('ArrowUp', { target, repeat: true });
  input.keyDown(down.event);
  input.keyDown(repeated.event);
  assert.equal(down.state.prevented, false);
  assert.equal(repeated.state.prevented, false);
  assert.deepEqual(seen, []);
  input.keyDown(keyDown('ArrowUp', { timeStamp: 1 }).event);
  input.keyDown(
    keyDown('ArrowLeft', { target: elementLike('button'), timeStamp: 2 }).event,
  );
  input.keyUp('ArrowUp');
  input.keyDown(keyDown('ArrowUp', { timeStamp: 3 }).event);
  assert.deepEqual(seen, ['"L" at 2', '"S" at 3']);
});

void test('ArrowUp held while no game is bound cannot spend a special at the next launch', () => {
  const { input, seen } = boundInput({});
  const before = keyDown('ArrowUp');
  input.keyDown(before.event);
  assert.equal(before.state.prevented, false);
  input.bind({ keys: { ArrowUp: 'S' } });
  input.keyDown(keyDown('ArrowUp', { repeat: true, timeStamp: 1 }).event);
  input.keyDown(keyDown('ArrowUp', { timeStamp: 2 }).event);
  input.keyUp('ArrowUp');
  input.keyDown(keyDown('ArrowUp', { timeStamp: 3 }).event);
  assert.deepEqual(seen, ['"S" at 3']);
});

void test('Escape closes an open native dialog without pausing the game beneath it', () => {
  const { input, seen } = boundInput();
  const target = Object.assign(new EventTarget(), {
    closest: (selector: string) =>
      selector === 'dialog[open]' ? new EventTarget() : null,
  });
  const exit = keyDown('Escape', { target });
  input.keyDown(exit.event);
  assert.equal(exit.state.prevented, false);
  assert.deepEqual(seen, []);
  input.keyUp('Escape');
  input.keyDown(keyDown('Escape', { target: elementLike('button') }).event);
  assert.deepEqual(seen, ['pause']);
});
