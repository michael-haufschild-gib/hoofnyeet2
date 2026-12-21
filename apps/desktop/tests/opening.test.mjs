import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { attachProfile } from '../main/window.mjs';
import { sourceOrigin } from '../main/origin.mjs';
import { keepOpening } from '../src/bootstrap.ts';

void test('an empty host commit keeps the cartoon until the first real screen paints and releases its observer', (t) => {
  const events = [];
  let painted = false;
  const root = {
    querySelector(selector) {
      assert.equal(selector, ':scope > main > *');
      return painted ? {} : null;
    },
  };
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'MutationObserver');
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'MutationObserver', prior);
    else delete globalThis.MutationObserver;
  });
  let changed;
  globalThis.MutationObserver = class {
    constructor(handler) {
      changed = handler;
    }
    observe(target, flags) {
      assert.equal(target, root);
      assert.deepEqual(flags, { childList: true, subtree: true });
    }
    disconnect() {
      events.push('released');
    }
  };
  keepOpening(root, { remove: () => events.push('lifted') });
  changed();
  assert.deepEqual(events, []);
  painted = true;
  changed();
  assert.deepEqual(events, ['released', 'lifted']);
});

void test('Only the installed main frame can reload after a startup failure and loses that ability on profile readiness', () => {
  const ipc = new EventEmitter();
  ipc.handle = () => {};
  const win = new EventEmitter();
  const calls = [];
  const sender = {
    mainFrame: { url: sourceOrigin + '/' },
    reload: (...args) => calls.push(args),
    send: () => {},
    isCrashed: () => false,
  };
  win.webContents = sender;
  win.isDestroyed = () => false;
  const frame = { sender, senderFrame: sender.mainFrame };
  attachProfile(win, ipc, {}, null);
  ipc.emit('profile:retry', { ...frame, senderFrame: { ...sender.mainFrame } });
  ipc.emit('profile:retry', { ...frame, sender: { ...sender } });
  sender.mainFrame.url = sourceOrigin + '/assets/test';
  ipc.emit('profile:retry', frame);
  assert.deepEqual(calls, []);
  sender.mainFrame.url = sourceOrigin + '/';
  ipc.emit('profile:retry', frame, 'https://example.org/');
  assert.deepEqual(calls, [[]]);
  ipc.emit('profile:ready', frame);
  ipc.emit('profile:retry', frame);
  assert.deepEqual(calls, [[]]);
});
