import assert from 'node:assert/strict';
import test from 'node:test';
import type { Json } from '@kiln/core';
import { type ActionMap, bindMap } from '../src/actions.ts';
import { BOX, boundInput, elementLike, LEGS, press } from './support/input.ts';

const MAP: ActionMap<Json> = {
  mouse: { 0: 'L', 1: 'S', 2: 'R' },
  zones: [
    { action: 'S', mousePrimary: true, rect: () => [160, 0, 80, 60] },
    { action: 'R', mousePrimary: true, rect: () => [320, 220, 70, 70] },
    ...(LEGS.zones ?? []),
  ],
};

/** One mouse pointer over the right half, clear of either drawn control. */
function mouse(button: number, buttons: number, at: number) {
  return press(1, 300, 150, at, { pointerType: 'mouse', button, buttons });
}

void test('mouse buttons press their own actions across the playfield, with primary clicks on drawn controls pressing the controls', () => {
  const { input, seen } = boundInput(MAP);
  const down = (
    x: number,
    y: number,
    button: number,
    buttons: number,
    ms: number,
  ) => {
    input.pointerDown(
      { ...mouse(button, buttons, ms), clientX: x, clientY: y },
      BOX,
    );
    input.pointerEnd(1);
  };
  down(300, 150, 0, 1, 1.5);
  down(80, 150, 2, 2, 2);
  down(80, 150, 1, 4, 3);
  down(340, 260, 0, 1, 4);
  down(210, 50, 0, 1, 5);
  down(210, 50, 2, 2, 6);
  down(340, 260, 1, 4, 7);
  down(300, 150, 3, 8, 8);
  assert.deepEqual(seen, [
    '"L" at 1.5',
    '"R" at 2',
    '"S" at 3',
    '"R" at 4',
    '"S" at 5',
    '"R" at 6',
    '"S" at 7',
  ]);
});

void test('a mouse map leaves touch and pen on their first matching zones and a missing primary binding keeps every zone clickable', () => {
  const { input, seen } = boundInput(MAP);
  input.pointerDown(press(2, 300, 150, 1), BOX);
  input.pointerDown(press(3, 210, 50, 2), BOX);
  input.pointerDown(
    press(4, 50, 150, 3, { pointerType: 'pen', button: 2, buttons: 2 }),
    BOX,
  );
  input.pointerDown(press(5, 210, 50, 4, { pointerType: 'pen' }), BOX);
  input.bind({ zones: MAP.zones, mouse: { 1: null } });
  input.pointerDown(mouse(0, 1, 5), BOX);
  input.pointerEnd(1);
  input.pointerDown(mouse(1, 4, 6), BOX);
  assert.deepEqual(seen, [
    '"R" at 1',
    '"S" at 2',
    '"L" at 3',
    '"S" at 4',
    '"R" at 5',
    'null at 6',
  ]);
});

void test('chorded mouse moves press only the newly held button and skip layout on motion, repeats and releases', () => {
  const { input, seen } = boundInput(MAP);
  let layouts = 0;
  const box = () => {
    layouts += 1;
    return BOX;
  };
  input.pointerDown(mouse(0, 1, 1), BOX);
  input.pointerMove(mouse(-1, 1, 2), box);
  input.pointerMove(mouse(2, 3, 3), box);
  input.pointerMove(mouse(2, 3, 4), box);
  input.pointerMove(mouse(1, 7, 5), box);
  input.pointerMove(mouse(2, 5, 6), box);
  input.pointerMove(mouse(1, 1, 7), box);
  input.pointerMove(mouse(2, 3, 8), box);
  input.pointerMove(mouse(0, 2, 9), box);
  input.pointerMove(mouse(0, 3, 10), box);
  assert.deepEqual(seen, [
    '"L" at 1',
    '"R" at 3',
    '"S" at 5',
    '"R" at 8',
    '"L" at 10',
  ]);
  assert.equal(layouts, 4);
});

void test('mouse mappings leave controls and captured chords outside the container alone and release capture when unbound', () => {
  const { input, capture, seen } = boundInput(MAP);
  input.pointerDown({ ...mouse(2, 2, 1), target: elementLike('button') }, BOX);
  input.pointerDown({ ...mouse(1, 4, 2), target: elementLike('input') }, BOX);
  input.pointerDown(mouse(0, 1, 3), BOX);
  input.pointerMove({ ...mouse(2, 3, 4), clientX: BOX.left - 1 }, () => BOX);
  input.bind({});
  input.pointerDown(mouse(1, 4, 5), BOX);
  assert.deepEqual(seen, ['"L" at 3']);
  assert.deepEqual(capture.calls, ['take 1', 'release 1']);
});

void test('bindMap allows extra buttons within the buttons mask and rejects invalid indices', () => {
  assert.throws(
    () => bindMap({ mouse: { 16: 'back' } }),
    /maps mouse button 16/,
  );
  assert.throws(
    () => bindMap({ mouse: { 1.5: 'middle' } }),
    /maps mouse button 1\.5/,
  );
});

void test('a scrolled chord consumes one held click and an extra mouse button releases its actual source', () => {
  const { input, seen } = boundInput({
    mouse: { 1: 'special', wheel: 'power', 5: 'special' },
    chords: {
      gapMs: 33,
      roll: true,
      pairs: [
        ['special', 'power', 'pair'],
        ['power', 'special', 'reverse'],
      ],
      release: [['special', 'up']],
      cancel: 'stop',
    },
  });
  const roll = (timeStamp: number) =>
    input.wheel(
      {
        ...mouse(0, 0, timeStamp),
        deltaX: 0,
        deltaY: 120,
        deltaMode: 0,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        defaultPrevented: false,
        preventDefault: () => {},
      },
      () => BOX,
    );
  input.pointerDown(mouse(1, 4, 30), BOX);
  roll(63);
  input.pointerEnd(1, 70);
  roll(180);
  input.pointerDown(mouse(5, 32, 203), BOX);
  input.pointerEnd(1, 207);
  assert.deepEqual(seen, [
    '"special" at 30',
    '"pair" at 63',
    '"up" at 70',
    '"power" at 180',
    '"reverse" at 203',
    '"up" at 207',
  ]);
});

void test('removing a primary binding leaves explicit drawn controls clickable and touch-only zones off the mouse', () => {
  const { input, seen } = boundInput({
    mouse: { 3: 'extra' },
    zones: [
      { action: 'drawn', mousePrimary: true, rect: () => [20, 20, 40, 40] },
      { action: 'touch', mousePrimary: false, rect: () => [0, 0, 400, 300] },
    ],
  });
  input.pointerDown(mouse(0, 1, 1), BOX);
  input.pointerDown(
    { ...mouse(0, 1, 2), clientX: BOX.left + 30, clientY: BOX.top + 30 },
    BOX,
  );
  input.pointerEnd(1);
  input.pointerDown(press(2, 300, 150, 3), BOX);
  assert.deepEqual(seen, ['"drawn" at 2', '"touch" at 3']);
});
