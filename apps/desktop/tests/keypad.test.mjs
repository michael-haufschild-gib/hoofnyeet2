import test from 'node:test';
import assert from 'node:assert/strict';
import { attachProfile } from '../main/window.mjs';
import { openDesktopStore } from '../main/steam.mjs';
import { storeFixture, secondSteamUser } from './steam-service.mjs';

function cabinet(t, bigPicture) {
  const f = storeFixture('composition');
  Object.assign(f.sdk.utils, {
    isSteamInBigPictureMode: () => bigPicture,
    showFloatingGamepadTextInput: (...values) => f.calls('digits', ...values),
  });
  f.win.isFocused = () => true;
  const store = openDesktopStore(
    f.app,
    f.manifest,
    f.offline,
    () => f.sdk,
    'win32',
    f.warn,
  );
  assert.equal(store.kind, 'steam');
  const { client } = store;
  t.after(() => client.close());
  const profile = { close: async () => {} };
  const dialog = { showMessageBox: async () => {} };
  attachProfile(f.win, f.ipc, profile, dialog, client);
  const send = (...args) => f.ipc.emit('profile:digits', f.frame, ...args);
  const ready = () => f.ipc.emit('profile:ready', f.frame);
  return { ...f, client, ready, send };
}

const field = [416, 92, 200, 80];
void test('a running Steam Big Picture window requests numeric input only on its own visible level field', (t) => {
  const room = cabinet(t, true);
  const { client, ready, send, ipc, frame, activate, events, win } = room;
  assert.equal(client.bigPicture, true);
  send(...field);
  ready();
  ipc.emit(
    'profile:digits',
    { ...frame, senderFrame: { url: 'fury://game/' } },
    ...field,
  );
  for (const invalid of [
    [0, 0, 0, 52],
    [5, 10, 24],
    [-1, 0, 5, 7],
    [1, 1, 8, 1.5],
    [1, 2, 3, 4, 5],
    [0, 0, 24, Infinity],
    [0, '2', 9, 10],
    [0, 0, 12, 2147483647],
  ])
    send(...invalid);
  activate(true);
  send(...field);
  activate(false);
  win.isFocused = () => false;
  send(...field);
  win.isFocused = () => true;
  win.isMinimized = () => true;
  send(...field);
  win.isMinimized = () => false;
  assert.deepEqual(events('digits'), []);
  send(...field);
  assert.deepEqual(events('digits'), [['digits', 3, ...field]]);
  room.data.steamId = secondSteamUser;
  send(...field);
  assert.deepEqual(events('digits'), [['digits', 3, ...field]]);
});

void test('an ordinary Steam desktop keeps the player keyboard and ignores floating keypad requests', (t) => {
  const { client, ready, send, events } = cabinet(t, false);
  assert.equal(client.bigPicture, false);
  ready();
  send(...field);
  assert.deepEqual(events('digits'), []);
});

void test('a rejected Big Picture keyboard leaves the dial and the next numeric tap usable', (t) => {
  const { sdk, ready, send, events } = cabinet(t, true);
  ready();
  const present = sdk.utils.showFloatingGamepadTextInput;
  sdk.utils.showFloatingGamepadTextInput = () => {
    throw new Error('no overlay');
  };
  send(...field);
  sdk.utils.showFloatingGamepadTextInput = present;
  send(0, 0, 220, 65);
  assert.deepEqual(events('digits'), [['digits', 3, 0, 0, 220, 65]]);
});
