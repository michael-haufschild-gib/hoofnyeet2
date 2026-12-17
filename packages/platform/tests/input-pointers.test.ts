import assert from 'node:assert/strict';
import test from 'node:test';
import { bindMap, zoneAt } from '../src/actions.ts';
import { atSideEdge, EDGE_GUARD_PX } from '../src/wire.ts';
import {
  BOX,
  boundInput,
  elementLike,
  LEGS,
  press,
  VIEWPORT,
} from './support/input.ts';

void test('a finger presses the zone under it, in container px, with its event timeStamp, and is captured', () => {
  const { input, capture, seen } = boundInput();
  input.pointerDown(press(1, BOX.left + 50, BOX.top + 10, 500.5), BOX);
  input.pointerDown(press(2, BOX.left + 350, BOX.top + 290, 501), BOX);
  assert.deepEqual(seen, ['"L" at 500.5', '"R" at 501']);
  assert.deepEqual(capture.calls, ['take 1', 'take 2']);
});

void test('two fingers held down on one zone both press, and a third press of the same pointer id presses again', () => {
  const { input, seen } = boundInput();
  input.pointerDown(press(1, 60, 60, 1), BOX);
  input.pointerDown(press(2, 70, 70, 2), BOX);
  input.pointerDown(press(1, 60, 60, 3), BOX);
  assert.deepEqual(seen, ['"L" at 1', '"L" at 2', '"L" at 3']);
});

void test('the zone edge belongs to the zone on its right, and a press outside every zone presses nothing', () => {
  const { input, capture, seen } = boundInput();
  input.pointerDown(press(1, BOX.left + 200, BOX.top + 5, 1), BOX);
  input.pointerDown(press(2, BOX.left + 199.5, BOX.top + 5, 2), BOX);
  input.pointerDown(press(3, BOX.left + 401, BOX.top + 5, 3), BOX);
  input.pointerDown(press(4, BOX.left + 5, BOX.top - 1, 4), BOX);
  assert.deepEqual(seen, ['"R" at 1', '"L" at 2']);
  assert.deepEqual(capture.calls, ['take 1', 'take 2']);
});

void test('a pen presses like a finger whichever of its buttons is down, while of a mouse only the main button presses', () => {
  const { input, seen } = boundInput();
  input.pointerDown(press(1, 50, 50, 1, { pointerType: 'pen' }), BOX);
  const barrel = { pointerType: 'pen', button: 2, buttons: 3 } as const;
  input.pointerDown(press(4, 300, 50, 4, barrel), BOX);
  input.pointerDown(
    press(2, 50, 50, 2, { pointerType: 'mouse', button: 2, buttons: 2 }),
    BOX,
  );
  input.pointerDown(press(2, 300, 50, 3, { pointerType: 'mouse' }), BOX);
  assert.deepEqual(seen, ['"L" at 1', '"R" at 4', '"R" at 3']);
});

void test('the main mouse button going down while the right one is held arrives as a pointermove and still presses', () => {
  const { input, seen } = boundInput();
  let layouts = 0;
  const box = () => {
    layouts += 1;
    return BOX;
  };
  const chord = { pointerType: 'mouse', button: 0, buttons: 3 } as const;
  input.pointerMove(press(1, 300, 50, 7, chord), box);
  const plain = { pointerType: 'mouse', button: -1, buttons: 3 } as const;
  input.pointerMove(press(1, 300, 50, 8, plain), box);
  input.pointerMove(press(2, 300, 50, 9, { button: 0, buttons: 1 }), box);
  assert.deepEqual(seen, ['"R" at 7']);
  assert.equal(layouts, 1);
});

void test('a press on a button or field of the page UI inside the container belongs to it and presses no zone', () => {
  const { input, capture, seen } = boundInput();
  input.pointerDown(
    press(1, 50, 50, 1, { target: elementLike('button') }),
    BOX,
  );
  input.pointerDown(press(2, 50, 50, 2, { target: elementLike('input') }), BOX);
  input.pointerDown(
    press(3, 50, 50, 3, { target: elementLike('canvas') }),
    BOX,
  );
  assert.deepEqual(seen, ['"L" at 3']);
  assert.deepEqual(capture.calls, ['take 3']);
});

void test('a pointer the browser will not capture still presses, and clear() releases only the pointers still held', () => {
  const { input, capture, seen } = boundInput();
  capture.refused.add(2);
  input.pointerDown(press(1, 50, 50, 1), BOX);
  input.pointerDown(press(2, 300, 50, 2), BOX);
  input.pointerDown(press(3, 300, 50, 3), BOX);
  input.pointerEnd(3);
  input.clear();
  assert.deepEqual(seen, ['"L" at 1', '"R" at 2', '"R" at 3']);
  assert.deepEqual(capture.calls, ['take 1', 'take 2', 'take 3', 'release 1']);
});

void test('zoneAt takes the first listed of overlapping zones and refuses a rect that is not finite', () => {
  const zones = [
    { action: 'wide', rect: () => [0, 0, 100, 100] as const },
    { action: 'inner', rect: () => [10, 10, 10, 10] as const },
    { action: 'broken', rect: () => [Number.NaN, 0, 500, 500] as const },
  ];
  assert.equal(zoneAt(zones, VIEWPORT, 15, 15)?.action, 'wide');
  assert.equal(zoneAt(zones, VIEWPORT, 200, 200), null);
});

void test('bindMap refuses a modifier key, a code mapped to an action and to pause, and a gamepad button that is no index', () => {
  assert.throws(
    () =>
      bindMap({
        keys: { ControlLeft: 'L', KeyP: 'R' },
        pause: ['KeyP', 'MetaRight'],
        pad: { 1.5: 'L' },
      }),
    {
      name: 'RangeError',
      message:
        '[AGENT FIX]: the action map maps ControlLeft, a modifier whose chords pass to the browser; maps MetaRight, a modifier whose chords pass to the browser; maps KeyP both to an action and to pause; maps gamepad button 1.5, not an index from 0. Map each code once, to an action or to pause, and press actions with plain keys.',
    },
  );
  assert.deepEqual(bindMap(LEGS).pad, [
    [4, 'L'],
    [5, 'R'],
  ]);
});

void test('the edge guard catches touches within 20 px of either side edge of the screen and no others', () => {
  assert.equal(EDGE_GUARD_PX, 20);
  assert.equal(atSideEdge([{ clientX: 19.5 }], 390), true);
  assert.equal(atSideEdge([{ clientX: 20 }], 390), false);
  assert.equal(atSideEdge([{ clientX: 370 }], 390), false);
  assert.equal(atSideEdge([{ clientX: 370.5 }], 390), true);
  assert.equal(atSideEdge([{ clientX: 200 }, { clientX: 2 }], 390), true);
  assert.equal(atSideEdge([], 390), false);
});
