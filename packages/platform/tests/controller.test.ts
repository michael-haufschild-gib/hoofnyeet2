import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createScope } from '@kiln/core';
import { webFrames } from '../src/frames.ts';
import { webLifecycle } from '../src/lifecycle.ts';
import { webInput } from '../src/wire.ts';
import { FakeElement } from './support/element.ts';
import { BOX, LEGS, press, VIEWPORT } from './support/input.ts';
import { domError, FakePage, withFields } from './support/page.ts';

function device(
  index: number,
  timestamp: number,
  down: readonly number[] = [],
  mapping: GamepadMappingType = 'standard',
) {
  const buttons = Array.from({ length: 17 }, (_, i) => ({
    pressed: down.includes(i),
  }));
  return {
    buttons,
    connected: true,
    index,
    mapping,
    timestamp,
  } as unknown as Gamepad;
}

function padInput(
  page: FakePage,
  scope: ReturnType<typeof createScope>,
  container = new FakeElement(),
) {
  const lifecycle = webLifecycle(page, scope);
  const frames = webFrames(page, lifecycle, scope);
  const viewport = { get: () => VIEWPORT, subscribe: () => () => undefined };
  return webInput(container, page, { lifecycle, viewport, frames }, scope);
}

function wiredPad(t: TestContext, ...atBoot: Gamepad[]) {
  const page = new FakePage();
  const scope = createScope('gamepad');
  t.after(() => scope.dispose());
  let samples = atBoot;
  page.navigator.getGamepads = () => samples;
  const field = new FakeElement();
  const input = padInput(page, scope, field);
  const actions: unknown[] = [];
  const gestures: string[] = [];
  input.onAction((action, ms) => actions.push([action, ms]));
  input.onGesture((kind) => gestures.push(kind));
  const frame = (ms: number, ...pads: Gamepad[]) => {
    samples = pads;
    page.frame(ms);
  };
  const plug = (gamepad: Gamepad) => page.fire('gamepadconnected', { gamepad });
  const unplug = (gamepad: Gamepad) =>
    page.fire('gamepaddisconnected', { gamepad });
  return { page, input, actions, gestures, frame, plug, unplug, scope, field };
}

const PLAY = { pad: { 0: 'S', 4: 'L', 5: 'R' } };

void test('a held face button pairs with POWER on every mouse button and keeps its own lift', (t) => {
  const { field, input, frame, actions } = wiredPad(t, device(0, 0));
  input.onPad(() => false);
  field.down.add(1);
  for (let button = 0; button < 16; button++) {
    input.bind({
      pad: { 0: 'sDown' },
      mouse: { [button]: 'P' },
      chords: {
        gapMs: 33,
        roll: true,
        pairs: [['sDown', 'P', { key: 'P', held: 'S' }]],
        release: [['sDown', 'sUp']],
        cancel: 'cancel',
      },
    });
    const at = 100 + button * 100;
    const buttons = button === 1 ? 4 : button === 2 ? 2 : 1 << button;
    frame(at, device(0, at, [0]));
    const mouse = { pointerType: 'mouse', button, buttons };
    input.pointerDown(press(1, 80, 60, at + 20, mouse), BOX);
    input.pointerEnd(1, at + 28);
    frame(at + 40, device(0, at + 40));
    assert.deepEqual(
      actions.splice(0),
      [
        ['sDown', at],
        [{ key: 'P', held: 'S' }, at + 20],
        ['sUp', at + 40],
      ],
      'mouse button ' + button,
    );
  }
});

void test('a title consumes the entire launch sample and gameplay gets both independent shoulders once on the following press', (t) => {
  const { input, actions, gestures, frame } = wiredPad(t, device(0, 0));
  const menus: number[] = [];
  let title = true;
  input.onPad((mask) => {
    if (!title) return false;
    menus.push(mask);
    title = false;
    input.bind(PLAY);
    return true;
  });
  frame(16, device(0, 10, [0, 4, 5]));
  frame(32, device(0, 23, [0, 4, 5]));
  frame(48, device(0, 39));
  frame(64, device(0, 50, [4, 5]));
  frame(80, device(0, 72, [4, 5]));
  frame(96, device(0, 85, [0, 5]));
  frame(112, device(0, 108, [0, 4, 5]));
  assert.deepEqual(menus, [49]);
  assert.deepEqual(actions, [
    ['L', 50],
    ['R', 50],
    ['S', 85],
    ['L', 108],
  ]);
  assert.deepEqual(gestures, []);
});

void test('one screen owns both pads on pause and a held button cannot cross an empty map during Again', (t) => {
  const { input, frame, actions } = wiredPad(t, device(0, 0), device(1, 0));
  const menus: number[] = [];
  input.bind(PLAY);
  input.onPad((mask) => {
    if (!(mask & (1 << 9))) return false;
    menus.push(mask);
    return true;
  });
  frame(16, device(0, 5, [4]), device(1, 6, [9, 5]));
  frame(32, device(0, 25, [4]), device(1, 26, [9, 5]));
  input.bind({});
  frame(48, device(0, 40, [0]), device(1, 41, [9]));
  input.bind(PLAY);
  frame(64, device(0, 55, [0]), device(1, 56, [9]));
  frame(80, device(0, 74, [4]), device(1, 75, [5]));
  assert.deepEqual(menus, [560]);
  assert.deepEqual(actions, [
    ['L', 74],
    ['R', 75],
  ]);
});

void test('held buttons at boot, focus restoration, visibility restoration and reconnection must come up before another press', (t) => {
  const held = device(0, 0, [0, 4]);
  const { page, input, frame, plug, unplug, actions, scope } = wiredPad(
    t,
    held,
  );
  input.bind(PLAY);
  input.onPad(() => false);
  frame(12, held);
  frame(24, device(0, 23));
  page.fire('blur');
  frame(36, held);
  page.fire('focus');
  frame(48, held);
  frame(60, device(0, 56));
  frame(72, device(0, 67, [4]));
  page.setVisibility('hidden');
  page.setVisibility('visible');
  frame(84, held);
  frame(96, device(0, 90));
  page.fire('pagehide', { persisted: true });
  page.fire('pageshow', { persisted: true });
  frame(108, held);
  plug(held);
  unplug(held);
  assert.equal(page.requested, 0);
  plug(held);
  frame(120, held);
  frame(132, device(0, 126));
  frame(144, device(0, 140, [0]));
  assert.deepEqual(actions, [
    ['L', 67],
    ['S', 140],
  ]);
  scope.dispose();
  plug(held);
  assert.equal(page.requested, 0);
});

void test('a standard screen ignores raw joystick layouts and detaching it releases the last title frame', (t) => {
  const { input, page, plug, frame, actions } = wiredPad(t);
  const masks: number[] = [];
  const off = input.onPad((mask) => {
    masks.push(mask);
    return false;
  });
  input.bind(PLAY);
  plug(device(0, 0, [], ''));
  frame(16, device(0, 10, [0], ''));
  plug(device(1, 17));
  frame(32, device(0, 20, [4], ''), device(1, 24, [5]));
  assert.deepEqual(actions, [['R', 24]]);
  assert.deepEqual(masks, [32]);
  input.bind({});
  assert.equal(page.requested, 1);
  off();
  assert.equal(page.requested, 0);
});

void test('a policy that blocks gamepads still lets the page arm its keyboard and send a kick', (t) => {
  const page = new FakePage();
  page.navigator.getGamepads = () => {
    throw domError('SecurityError');
  };
  const scope = createScope('denied');
  t.after(() => scope.dispose());
  const input = padInput(page, scope);
  const actions: unknown[] = [];
  input.onAction((action) => actions.push(action));
  input.bind(LEGS);
  page.dispatchEvent(withFields(new Event('keydown'), { code: 'KeyF' }));
  assert.deepEqual(actions, ['L']);
  assert.equal(page.requested, 0);
});

void test('a controller that connects during blur cannot kick from its first restored sample', (t) => {
  const { page, input, plug, frame, actions } = wiredPad(t);
  input.bind(PLAY);
  input.onPad(() => false);
  page.fire('blur');
  plug(device(0, 5));
  page.fire('focus');
  frame(16, device(0, 12, [5]));
  frame(32, device(0, 25));
  frame(48, device(0, 42, [5]));
  assert.deepEqual(actions, [['R', 42]]);
});

void test('a menu click dispatched by a controller never marks the page activated or wakes gesture listeners', (t) => {
  const { page, input, frame, gestures } = wiredPad(t, device(0, 0));
  input.onPad(() => {
    page.fire('click');
    return true;
  });
  frame(16, device(0, 10, [0]));
  assert.equal(input.activated, false);
  assert.deepEqual(gestures, []);
});

void test('mirrored keyboard and gamepad actions at one timestamp count once in either order without eating the other shoulder', (t) => {
  const { page, input, frame, actions } = wiredPad(t, device(0, 0));
  input.bind(LEGS);
  input.onPad(() => false);
  const key = (code: string, timeStamp: number) => {
    page.dispatchEvent(withFields(new Event('keydown'), { code, timeStamp }));
    page.dispatchEvent(withFields(new Event('keyup'), { code, timeStamp }));
  };
  key('KeyF', 10);
  frame(16, device(0, 10, [4, 5]));
  frame(32, device(0, 20));
  frame(48, device(0, 40, [4]));
  key('KeyF', 40);
  key('KeyJ', 40);
  key('KeyF', 41);
  key('KeyF', 41);
  assert.deepEqual(actions, [
    ['L', 10],
    ['R', 10],
    ['L', 40],
    ['R', 40],
    ['L', 41],
    ['L', 41],
  ]);
});

void test('two held controller buttons send one ordered pair and lift before the next down in a single sample', (t) => {
  const { input, frame, actions, unplug } = wiredPad(t, device(0, 0));
  const holds: number[][] = [];
  input.onPad((edges, held) => {
    holds.push([edges, held]);
    return false;
  });
  input.bind({
    ...PLAY,
    chords: {
      gapMs: 56,
      pairs: [
        ['S', 'L', 'SL'],
        ['R', 'S', 'RS'],
        ['S', 'R', 'SR'],
      ],
      release: [['S', 'up']],
      cancel: 'drop',
    },
  });
  frame(16, device(0, 12, [0, 4]));
  frame(32, device(0, 24, [0, 4]));
  frame(48, device(0, 40, [5]));
  frame(64, device(0, 52, []));
  frame(80, device(0, 70, [0]));
  unplug(device(0, 79, [0]));
  assert.deepEqual(holds.slice(0, 4), [
    [17, 17],
    [32, 32],
    [0, 0],
    [1, 1],
  ]);
  assert.deepEqual(actions.slice(0, 5), [
    ['S', 12],
    ['SL', 12],
    ['up', 40],
    ['R', 40],
    ['S', 70],
  ]);
  assert.equal(actions.length, 6);
  assert.equal(Array.isArray(actions[5]) && actions[5][0], 'drop');
});

void test('a disabled trigger held through unlock cannot steal the next face button or its release', (t) => {
  const { input, frame, actions } = wiredPad(t, device(0, 0));
  let unlocked = false;
  input.bind({
    pad: { 0: 'face', 6: 'trigger' },
    enabled: (key) => key !== 'trigger' || unlocked,
    chords: {
      gapMs: 66,
      pairs: [['trigger', 'face', 'pair']],
      release: [['face', 'up']],
      cancel: 'drop',
    },
  });
  input.onPad(() => false);
  frame(10, device(0, 10, [6]));
  unlocked = true;
  frame(20, device(0, 20, [0, 6]));
  frame(30, device(0, 30));
  frame(40, device(0, 40, [6]));
  frame(50, device(0, 50, [6, 0]));
  assert.deepEqual(actions, [
    ['face', 20],
    ['up', 30],
    ['trigger', 40],
    ['pair', 50],
  ]);
});

void test('a disabled key cannot consume a newly unlocked controller down at the same timestamp', (t) => {
  const { input, frame, page, actions } = wiredPad(t, device(0, 0));
  let open = false;
  input.bind({ ...LEGS, enabled: () => open });
  input.onPad(() => false);
  page.dispatchEvent(
    withFields(new Event('keydown'), { code: 'KeyF', timeStamp: 10 }),
  );
  open = true;
  frame(16, device(0, 10, [4]));
  assert.deepEqual(actions, [['L', 10]]);
});
