import assert from 'node:assert/strict';
import test from 'node:test';
import { createScope, type Json } from '@kiln/core';
import { bindMap } from '../src/actions.ts';
import { webFrames } from '../src/frames.ts';
import { webLifecycle } from '../src/lifecycle.ts';
import { webPad, type PadScreen } from '../src/pad.ts';
import { FakePage, withFields } from './support/page.ts';

/** A gamepad at `index` whose buttons in `down` are pressed, sampled at `timestamp`. */
function gamepad(
  index: number,
  down: readonly number[],
  timestamp: number,
  connected = true,
  id = '',
): Gamepad {
  const buttons = Array.from({ length: 17 }, (_, button) => ({
    pressed: down.includes(button),
  }));
  return {
    id,
    index,
    timestamp,
    buttons,
    mapping: 'standard',
    connected,
  } as unknown as Gamepad;
}

/** A page with one pad slot the test fills, frames, and the presses the pad makes. */
function padded() {
  const page = new FakePage();
  let pads: (Gamepad | null)[] = [null];
  page.navigator.getGamepads = () => pads;
  const scope = createScope('test');
  const frames = webFrames(page, webLifecycle(page, scope), scope);
  const presses: string[] = [];
  const lifts: [number, boolean][] = [];
  const bind = webPad(
    page,
    frames,
    (action: Json, ms: number) =>
      presses.push(`${JSON.stringify(action)} at ${ms}`),
    scope,
    undefined,
    (_id, ms, cancelled) => lifts.push([ms, cancelled]),
  );
  const connect = (index: number) =>
    page.dispatchEvent(
      withFields(new Event('gamepadconnected'), { gamepad: { index } }),
    );
  return {
    page,
    scope,
    presses,
    lifts,
    bind: (pad: Record<number, Json>, screen?: PadScreen) =>
      bind(bindMap({ pad }), screen),
    setPads: (next: (Gamepad | null)[]) => {
      pads = next;
    },
    connect,
  };
}

void test('only identified standard controllers expose a button guide and neutral unplug retires it without another lift', () => {
  const pad = padded();
  const samples: unknown[] = [];
  pad.bind({ 4: 'left' }, (_, _held, changes) => {
    for (const change of changes) {
      const { legend, pressed, released, cancelled } = change;
      samples.push([legend, pressed, released, cancelled, 'id' in change]);
    }
    return false;
  });
  for (const [id, legend] of [
    ['054c-09cc-Wireless Controller', 'playstation'],
    [
      'Wireless Controller (STANDARD GAMEPAD Vendor: 054C Product: 0CE6)',
      'playstation',
    ],
    ['DualSense Edge Wireless Controller', 'playstation'],
    ['Steam Deck Controller', 'deck'],
    ['28de-1205-Valve', 'deck'],
    ['Xbox Wireless Controller', 'xbox'],
    ['045e-0b13-Wireless Controller', 'xbox'],
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', undefined],
    ['045e-028e-Xbox 360 Controller', undefined],
    ['28de-11ff-Steam Deck', undefined],
    ['Steam Virtual Gamepad (Vendor: 28de Product: 1205)', undefined],
    ['Xbox Wireless Controller (Vendor: 1234 Product: 5678)', undefined],
    ['Wireless Controller', undefined],
    ['', undefined],
  ] as const) {
    const game = gamepad(0, [], 0, true, id);
    pad.page.fire('gamepadconnected', { gamepad: game });
    pad.setPads([gamepad(0, [4], 11)]);
    pad.page.frame(16);
    pad.setPads([gamepad(0, [], 23)]);
    pad.page.frame(32);
    pad.page.fire('gamepaddisconnected', { gamepad: game });
    assert.deepEqual(samples.splice(0), [
      [legend, 16, 0, false, false],
      [legend, 0, 16, false, false],
      [legend, 0, 0, true, false],
    ]);
    assert.deepEqual(pad.presses.splice(0), ['"left" at 11']);
    assert.deepEqual(pad.lifts.splice(0), [[23, false]]);
  }
  pad.scope.dispose();
});

void test('a disconnected sample before the unplug event cancels the same hold exactly once for the screen and the fight', () => {
  for (const buttons of [[], [0]]) {
    const pad = padded();
    const cancelled: number[] = [];
    pad.bind({ 0: 'A' }, (_pressed, _held, changes) => {
      for (const change of changes)
        if (change.cancelled && change.released === 1)
          cancelled.push(change.atMs);
      return false;
    });
    pad.connect(0);
    pad.setPads([gamepad(0, [0], 95)]);
    pad.page.frame(100);
    const device = gamepad(0, buttons, 109, false);
    pad.setPads([device]);
    pad.page.frame(111);
    pad.page.fire('gamepaddisconnected', { gamepad: device });
    assert.deepEqual(cancelled, [109]);
    assert.deepEqual(pad.lifts, [[109, true]]);
    assert.deepEqual(pad.presses, ['"A" at 95']);
    pad.scope.dispose();
  }
});

void test('screen and fight receive identical shoulder timestamps across frames and fall back only for invalid samples', () => {
  const pad = padded();
  const strokes: string[] = [];
  pad.bind({ 4: 'L', 5: 'R' }, (_pressed, _held, changes) => {
    for (const change of changes)
      if (change.pressed)
        strokes.push(
          (change.pressed === 16 ? '"L"' : '"R"') + ' at ' + change.atMs,
        );
    return false;
  });
  pad.connect(0);
  function frame(ms: number, stamp: number, ...held: number[]) {
    pad.setPads([gamepad(0, held, stamp)]);
    pad.page.frame(ms);
  }
  frame(100, 95, 4);
  frame(100 + 100 / 3, 126, 4, 5);
  frame(164, 163);
  frame(200, 0, 5);
  frame(232, -1, 4);
  frame(264, 265, 5);
  frame(296, Number.NaN, 4);
  frame(328, Number.POSITIVE_INFINITY, 5);
  assert.deepEqual(strokes, [
    '"L" at 95',
    '"R" at 126',
    '"R" at 200',
    '"L" at 232',
    '"R" at 264',
    '"L" at 296',
    '"R" at 328',
  ]);
  assert.deepEqual(strokes, pad.presses);
  pad.scope.dispose();
});

void test('one menu sample keeps both pad identities, cancels only the unplugged hold and seeds a reconnect without pressing', () => {
  const pad = padded();
  const frames: unknown[] = [];
  pad.bind({ 0: 'A' }, (pressed, held, changes) => {
    frames.push([
      pressed,
      held,
      changes.map(({ index, pressed, released, atMs, cancelled }) => [
        index,
        pressed,
        released,
        atMs,
        cancelled,
      ]),
    ]);
    return true;
  });
  pad.connect(0);
  pad.connect(1);
  pad.setPads([gamepad(0, [0], 91), gamepad(1, [0], 94)]);
  pad.page.frame(100);
  pad.page.fire('gamepaddisconnected', { gamepad: gamepad(0, [0], 100) });
  pad.page.fire('gamepadconnected', { gamepad: gamepad(0, [0], 105) });
  pad.page.frame(115);
  pad.setPads([gamepad(0, [], 118), gamepad(1, [0], 94)]);
  pad.page.frame(120);
  pad.setPads([gamepad(0, [0], 125), gamepad(1, [], 123)]);
  pad.page.frame(130);
  assert.deepEqual(frames, [
    [
      1,
      1,
      [
        [0, 1, 0, 91, false],
        [1, 1, 0, 94, false],
      ],
    ],
    [0, 1, [[0, 0, 1, 100, true]]],
    [0, 1, [[0, 0, 1, 118, false]]],
    [
      1,
      1,
      [
        [0, 1, 0, 125, false],
        [1, 0, 1, 123, false],
      ],
    ],
  ]);
  assert.deepEqual(pad.presses, []);
  pad.scope.dispose();
});

void test('a mapped gamepad button presses once when it goes down, stamped with the pad sample time, until it comes up', () => {
  const pad = padded();
  pad.bind({ 4: 'L', 5: 'R' });
  pad.connect(0);
  pad.setPads([gamepad(0, [4], 10)]);
  pad.page.frame(16);
  pad.page.frame(32);
  pad.setPads([gamepad(0, [], 40)]);
  pad.page.frame(48);
  pad.setPads([gamepad(0, [4, 5], 60)]);
  pad.page.frame(64);
  assert.deepEqual(pad.presses, ['"L" at 10', '"L" at 60', '"R" at 60']);
});

void test('a pad sample time of 0 or later than the frame stamps the press with the frame time', () => {
  const pad = padded();
  pad.bind({ 0: 'jump' });
  pad.connect(0);
  pad.setPads([gamepad(0, [0], 0)]);
  pad.page.frame(16);
  pad.setPads([gamepad(0, [], 0), gamepad(1, [0], 99)]);
  pad.connect(1);
  pad.page.frame(32);
  assert.deepEqual(pad.presses, ['"jump" at 16', '"jump" at 32']);
});

void test('the pads are read each frame only while one is connected and the map names a button', () => {
  const pad = padded();
  pad.connect(0);
  assert.equal(pad.page.requested, 0);
  pad.bind({ 4: 'L' });
  assert.equal(pad.page.requested, 1);
  pad.page.dispatchEvent(
    withFields(new Event('gamepaddisconnected'), { gamepad: { index: 0 } }),
  );
  assert.equal(pad.page.requested, 0);
  pad.connect(0);
  pad.bind({});
  assert.equal(pad.page.requested, 0);
});

void test('a pad already connected when the page loads is read without a gamepadconnected event', () => {
  const page = new FakePage();
  page.navigator.getGamepads = () => [gamepad(0, [2], 5)];
  const scope = createScope('test');
  const frames = webFrames(page, webLifecycle(page, scope), scope);
  const presses: Json[] = [];
  const bind = webPad(page, frames, (action) => presses.push(action), scope);
  bind(bindMap({ pad: { 2: 'B' } }));
  page.frame(16);
  assert.deepEqual(presses, ['B']);
});

void test('disposing the scope stops reading the pads and ignores later gamepadconnected events', () => {
  const pad = padded();
  pad.bind({ 4: 'L' });
  pad.connect(0);
  pad.scope.dispose();
  assert.equal(pad.page.requested, 0);
  pad.connect(1);
  assert.equal(pad.page.requested, 0);
});

void test('a page without navigator.getGamepads presses nothing, even after a gamepadconnected event', () => {
  const bare = new FakePage();
  const scope = createScope('bare');
  const frames = webFrames(bare, webLifecycle(bare, scope), scope);
  const presses: Json[] = [];
  const bind = webPad(bare, frames, (action) => presses.push(action), scope);
  bind(bindMap({ pad: { 4: 'L' } }));
  bare.dispatchEvent(
    withFields(new Event('gamepadconnected'), { gamepad: { index: 0 } }),
  );
  bare.frame(16);
  bare.frame(32);
  assert.deepEqual(presses, []);
});
