import assert from 'node:assert/strict';
import test from 'node:test';
import { createScope, type Json } from '@kiln/core';
import { bindMap } from '../src/actions.ts';
import { webFrames } from '../src/frames.ts';
import { webLifecycle } from '../src/lifecycle.ts';
import { webPad } from '../src/pad.ts';
import { FakePage, withFields } from './support/page.ts';

/** A gamepad at `index` whose buttons in `down` are pressed, sampled at `timestamp`. */
function gamepad(
  index: number,
  down: readonly number[],
  timestamp: number,
): Gamepad {
  const buttons = Array.from({ length: 17 }, (_, button) => ({
    pressed: down.includes(button),
  }));
  return { index, timestamp, buttons } as unknown as Gamepad;
}

/** A page with one pad slot the test fills, frames, and the presses the pad makes. */
function padded() {
  const page = new FakePage();
  let pads: (Gamepad | null)[] = [null];
  page.navigator.getGamepads = () => pads;
  const scope = createScope('test');
  const frames = webFrames(page, webLifecycle(page, scope), scope);
  const presses: string[] = [];
  const bind = webPad(
    page,
    frames,
    (action: Json, ms: number) =>
      presses.push(`${JSON.stringify(action)} at ${ms}`),
    scope,
  );
  const connect = (index: number) =>
    page.dispatchEvent(
      withFields(new Event('gamepadconnected'), { gamepad: { index } }),
    );
  return {
    page,
    scope,
    presses,
    bind: (pad: Record<number, Json>) => bind(bindMap({ pad })),
    setPads: (next: (Gamepad | null)[]) => {
      pads = next;
    },
    connect,
  };
}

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
