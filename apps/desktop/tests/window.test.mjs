import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm, mkdir, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { attachProfile, desktopWindow } from '../main/window.mjs';
import { sourceOrigin } from '../main/origin.mjs';
import { localFiles } from '../main/files.mjs';

async function profileWindow(t, choice = 0) {
  const root = await mkdtemp(join(tmpdir(), 'fury-window-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const ipc = new EventEmitter();
  const handlers = new Map();
  ipc.handle = (channel, fn) => handlers.set(channel, fn);
  const sent = [];
  const sender = {
    mainFrame: { url: sourceOrigin + '/' },
    send: (...row) => sent.push(row),
    isCrashed: () => false,
  };
  const frame = { sender, senderFrame: sender.mainFrame };
  const win = new EventEmitter();
  win.webContents = sender;
  win.isDestroyed = () => false;
  const events = [];
  win.close = () => {
    win.emit('close', { preventDefault: () => events.push('blocked') });
    events.push('closed');
  };
  const request = () =>
    win.listeners('close')[0]({
      preventDefault: () => events.push('held'),
    });
  const dialog = { showMessageBox: async () => ({ response: choice }) };
  attachProfile(win, ipc, localFiles(root), dialog);
  await handlers.get('profile:load')(frame);
  ipc.emit('profile:ready', frame);
  const commit = (revision, clean) =>
    handlers.get('profile:commit')(frame, {
      key: 'kiln:boot',
      text: JSON.stringify({
        version: 1,
        data: { token: null, clean, crashes: 0 },
      }),
      revision,
    });
  const finish = (ticket, ok, source = frame) =>
    ipc.listeners('profile:finished')[0](source, ticket, ok);
  return {
    root,
    events,
    request,
    finish,
    commit,
    sender,
    sent,
    win,
    handlers,
    frame,
  };
}

void test('the desktop finishes accepted disk writes and rejects late exit messages before closing the window', async (t) => {
  const { root, events, request, finish, commit } = await profileWindow(t);
  assert.equal((await commit(1, false)).status, 'ok');
  request();
  const pending = commit(2, true).then((result) => events.push(result.status));
  const leaving = finish(1, true);
  const late = commit(3, true);
  await Promise.all([pending, leaving]);
  assert.deepEqual(events, ['held', 'ok', 'closed']);
  assert.deepEqual(await late, { revision: 3, status: 'blocked' });
  assert.equal((await commit(4, false)).status, 'blocked');
  assert.deepEqual((await readdir(root)).sort(), [
    'boot.kv',
    'boot.kv.previous',
  ]);
  const read = async (name) =>
    JSON.parse(await readFile(join(root, name), 'utf8'));
  assert.equal((await read('boot.kv')).revision, 2);
  assert.equal((await read('boot.kv.previous')).revision, 1);
});

void test('returning to a minimized game allows another save and a fresh close acknowledgement', async (t) => {
  const { request, finish, commit, sent, win } = await profileWindow(t);
  win.emit('minimize');
  request();
  await finish(1, false);
  assert.equal((await commit(1, false)).status, 'ok');
  request();
  await finish(1, true);
  assert.equal((await commit(2, true)).status, 'ok');
  await finish(2, true);
  assert.equal((await commit(3, true)).status, 'blocked');
  assert.deepEqual(sent, [
    ['profile:visibility', 'hidden'],
    ['profile:finish', 1],
    ['profile:visibility', 'hidden'],
    ['profile:finish', 2],
  ]);
});

void test('quit without saving still completes the main process write in flight', async (t) => {
  const { request, finish, commit, events } = await profileWindow(t, 1);
  request();
  const pending = commit(1, false).then((result) => events.push(result.status));
  await finish(1, false);
  await pending;
  assert.deepEqual(events, ['held', 'ok', 'closed']);
  assert.equal((await commit(2, true)).status, 'blocked');
});

void test('a crashed renderer can leave after the last accepted write without waiting for an impossible acknowledgement', async (t) => {
  const { request, commit, sender, events, sent } = await profileWindow(t);
  const pending = commit(1, false).then((result) => events.push(result.status));
  sender.isCrashed = () => true;
  await request();
  await pending;
  assert.deepEqual(events, ['held', 'ok', 'closed']);
  assert.deepEqual(sent, []);
  assert.equal((await commit(2, true)).status, 'blocked');
});

void test('The desktop waits for one close acknowledgement and offers a return to the game after a failed save', async (t) => {
  const { request, finish, sender, handlers, frame, events, sent } =
    await profileWindow(t);
  const other = { sender, senderFrame: { ...sender.mainFrame } };
  assert.throws(() => handlers.get('profile:load')(other), /denied/);
  assert.throws(() => handlers.get('profile:commit')(other, {}), /denied/);
  assert.deepEqual(
    (await handlers.get('profile:load')(frame)).map((item) => item.key),
    [
      'hoof-and-yeet:fury',
      'hoof-and-yeet:fury:v1',
      'kiln:boot',
      'hoof-and-yeet:fury:keyboard',
    ],
  );
  request();
  request();
  assert.deepEqual(sent, [['profile:finish', 1]]);
  await finish(1, true, other);
  assert.deepEqual(events, ['held', 'held']);
  await finish(1, false);
  assert.deepEqual(events, ['held', 'held']);
  request();
  await finish(1, true);
  assert.deepEqual(events, ['held', 'held', 'held']);
  await finish(2, true);
  assert.deepEqual(events, ['held', 'held', 'held', 'closed']);
  assert.deepEqual(sent, [
    ['profile:finish', 1],
    ['profile:visibility', 'visible'],
    ['profile:finish', 2],
  ]);
});

void test('Task switching stays live while minimize and hide cross once after a trusted preload is ready', () => {
  const ipc = new EventEmitter(),
    win = new EventEmitter(),
    messages = [];
  ipc.handle = () => {};
  const sender = {
    mainFrame: { url: sourceOrigin + '/' },
    isCrashed: () => false,
    send: (...row) => messages.push(row),
  };
  win.webContents = sender;
  win.isDestroyed = () => false;
  const frame = { sender, senderFrame: sender.mainFrame };
  attachProfile(win, ipc, {}, null);
  win.emit('minimize');
  ipc.emit('profile:ready', { sender, senderFrame: {} });
  assert.deepEqual(messages, []);
  ipc.emit('profile:ready', frame);
  win.emit('blur');
  win.emit('focus');
  win.emit('hide');
  win.emit('restore');
  assert.deepEqual(messages, [['profile:visibility', 'hidden']]);
  win.emit('show');
  win.emit('show');
  win.emit('blur');
  win.emit('focus');
  win.emit('minimize');
  win.emit('restore');
  assert.deepEqual(messages, [
    ['profile:visibility', 'hidden'],
    ['profile:visibility', 'visible'],
    ['profile:visibility', 'hidden'],
    ['profile:visibility', 'visible'],
  ]);
});

function sessionStub() {
  const ses = new EventEmitter();
  const handlers = {};
  ses.protocol = {
    handle: (key, handler) => {
      handlers[key] = handler;
    },
  };
  ses.webRequest = {
    onBeforeRequest: (handler) => {
      handlers.request = handler;
    },
  };
  ses.setPermissionCheckHandler = (handler) => {
    handlers.check = handler;
  };
  ses.setPermissionRequestHandler = (handler) => {
    handlers.ask = handler;
  };
  class MockWindow extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.webContents = new EventEmitter();
      this.webContents.setWindowOpenHandler = (handler) => {
        handlers.popup = handler;
      };
    }
  }
  return { ses, handlers, MockWindow };
}

void test('One offline session resolves the local origin and denies external requests, windows, permissions and navigation', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'fury-app-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'player'));
  const { ses, handlers, MockWindow } = sessionStub();
  const entry = {
    path: '/index.html',
    url: '/index.html',
    digest: 'f'.repeat(64),
    type: 'text/html',
    bytes: 23,
  };
  const bundle = { target: 'desktop', files: [entry] };
  assert.throws(
    () => desktopWindow(MockWindow, ses, root, { ...bundle, target: 'web' }),
    /player/,
  );
  const win = desktopWindow(MockWindow, ses, root, bundle);
  const web = win.options.webPreferences;
  assert.equal(web.session, ses);
  assert.equal(web.sandbox, true);
  assert.equal(web.webSecurity, true);
  assert.equal(web.devTools, false);
  assert.equal(web.nodeIntegration, false);
  assert.equal(web.contextIsolation, true);
  assert.equal(web.webviewTag, false);
  assert.equal(web.preload, join(root, 'preload.cjs'));
  assert.equal(
    (await handlers.fury(new Request('fury://game/nope'))).status,
    404,
  );
  const cancel = (url) => {
    let blocked;
    handlers.request({ url }, (reply) => {
      blocked = reply.cancel;
    });
    return blocked;
  };
  for (const url of [
    'https://example.org',
    'ws://localhost',
    'fury://game.evil/',
    'blob:https://game/',
    'file:///private',
  ]) {
    assert.equal(cancel(url), true, url);
  }
  for (const url of [
    'fury://game/',
    'blob:fury://game/abcd',
    'data:image/svg+xml,hello',
  ])
    assert.equal(cancel(url), false, url);
  let granted;
  handlers.ask(null, 'notifications', (answer) => {
    granted = answer;
  });
  assert.equal(granted, false);
  assert.equal(handlers.check(), false);
  assert.deepEqual(handlers.popup(), { action: 'deny' });
  let stopped = 0;
  const event = { preventDefault: () => stopped++ };
  for (const eventName of [
    'will-navigate',
    'will-frame-navigate',
    'will-attach-webview',
    'will-redirect',
  ])
    win.webContents.emit(eventName, event);
  ses.emit('will-download', event);
  assert.equal(stopped, 5);
});
