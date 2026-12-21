import assert from 'node:assert/strict';
import test from 'node:test';
import { displayCommand } from '../main/window.mjs';

void test('the Mac full-screen shortcut expands and restores the same game window without entering another Space', () => {
  let borderless = false;
  const actions = [];
  const win = {
    isDestroyed: () => false,
    isSimpleFullScreen: () => borderless,
    isFullScreen: () => borderless,
    setSimpleFullScreen(value) {
      actions.push(value);
      borderless = value;
    },
  };
  const item = displayCommand('darwin');
  assert.equal(item.accelerator, 'Control+Command+F');
  item.click(null, win);
  item.click(null, win);
  assert.deepEqual(actions, [true, false]);
});

void test('the Mac shortcut exits a native green-button Space and ignores a missing or closed game', () => {
  const actions = [];
  const item = displayCommand('darwin');
  item.click(null, undefined);
  item.click(null, { isDestroyed: () => true });
  item.click(null, {
    isDestroyed: () => false,
    isSimpleFullScreen: () => false,
    isFullScreen: () => true,
    setFullScreen: (value) => actions.push(value),
  });
  assert.deepEqual(actions, [false]);
});

void test('Windows keeps its native full-screen menu and keyboard accelerator', () => {
  assert.deepEqual(displayCommand('win32'), { role: 'togglefullscreen' });
});
