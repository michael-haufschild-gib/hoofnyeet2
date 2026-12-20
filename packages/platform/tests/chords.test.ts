import assert from 'node:assert/strict';
import test from 'node:test';
import { InputChords, type ActionChords } from '../src/index.ts';

const shape: ActionChords<string> = {
  gapMs: 60,
  pairs: [
    ['red', 'blue', 'red-blue'],
    ['blue', 'red', 'blue-red'],
    ['blue', 'green', 'waves'],
  ],
  release: [['red', 'lift']],
  cancel: 'abandon',
};

void test('two overlapping presses on the boundary carry their physical order and one release', () => {
  const contact = new InputChords(shape);
  assert.equal(contact.press('KeyA', 'red', 4), 'red');
  assert.equal(contact.press(2, 'blue', 64), 'red-blue');
  assert.equal(contact.release('KeyA'), 'lift');
  assert.equal(contact.release('KeyA'), undefined);
  assert.equal(contact.release(2), undefined);
  assert.equal(contact.press(2, 'blue', 102), 'blue');
  assert.equal(contact.press('KeyA', 'red', 102), 'blue-red');
  assert.equal(contact.release('KeyA', true), 'abandon');
});

void test('quick releases, delayed fingers and a third overlapping hand never complete a two-button chord', () => {
  const contact = new InputChords(shape);
  contact.press('left', 'red', 1);
  assert.equal(contact.release('left'), 'lift');
  assert.equal(contact.press('right', 'blue', 2), 'blue');
  assert.equal(contact.press(3, 'red', 62.5), 'red');
  assert.equal(contact.press(4, 'blue', 63), 'blue');
  assert.equal(contact.release(3), 'lift');
  contact.release(4);
  assert.equal(contact.press(5, 'green', 65), 'green');
  assert.equal(contact.clear(), 'abandon');
  assert.equal(contact.clear(), undefined);
  assert.equal(contact.press('right', 'blue', 66), 'blue');
});

void test('rebinding and a repeated pointer identifier discard stale partners without losing the new press', () => {
  const contact = new InputChords(shape);
  contact.press(2, 'red', 10);
  assert.equal(contact.press(2, 'blue', 11), 'blue');
  assert.equal(contact.press(3, 'green', 13), 'waves');
  assert.equal(contact.clear(), 'abandon');
  assert.equal(contact.release(2, true), undefined);
  assert.equal(contact.press(3, 'red', 18), 'red');
  assert.equal(contact.press('KeyF', 'blue', 17), 'blue');
});

void test('multiple aliases of the same action still press twice and only the final release lifts it', () => {
  const contact = new InputChords(shape);
  assert.equal(contact.press(4, 'red', 0), 'red');
  assert.equal(contact.press('KeyR', 'red', 1), 'red');
  assert.equal(contact.release(4), undefined);
  assert.equal(contact.release('KeyR'), 'lift');
  assert.equal(contact.clear(), undefined);
});

void test('two frame stamps exactly eight steps apart form a held pair while a real 66.671 ms gap stays separate', () => {
  for (const first of [1100, 5100, 50_000_100]) {
    for (const gapMs of [8000 / 120, 66.671]) {
      const contact = new InputChords({ ...shape, gapMs: 8000 / 120 });
      assert.equal(contact.press(1, 'red', first), 'red');
      assert.equal(
        contact.press(2, 'blue', first + gapMs),
        gapMs === 66.671 ? 'blue' : 'red-blue',
      );
      assert.equal(contact.release(1), 'lift');
    }
  }
});

void test('a rolled pair allows a lift and a reused pointer through exactly 33 milliseconds and never crosses a cancellation', () => {
  for (const first of [0, 12.51, 8000000.2]) {
    for (const gap of [0, 33, 33.001]) {
      const hand = new InputChords({
        ...shape,
        gapMs: 33,
        roll: true,
        sequenceMs: 200,
      });
      hand.press(1, 'red', first);
      assert.equal(hand.release(1), 'lift');
      assert.equal(
        hand.press(1, 'blue', first + gap),
        gap > 33 ? 'blue' : 'red-blue',
      );
      assert.equal(hand.release(1, true), 'abandon');
      assert.equal(hand.press(2, 'red', first + gap + 1), 'red');
      hand.release(2);
      assert.equal(hand.clear(), 'abandon');
      assert.equal(hand.press(3, 'blue', first + gap + 3), 'blue');
    }
  }
});

void test('a complete pair consumes both presses even when a third button follows within the roll window', () => {
  const hand = new InputChords({ ...shape, gapMs: 33, roll: true });
  hand.press(1, 'red', 1);
  assert.equal(hand.press(2, 'blue', 10), 'red-blue');
  hand.release(1);
  assert.equal(hand.press(3, 'green', 20), 'green');
});
