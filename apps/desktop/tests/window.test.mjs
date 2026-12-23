import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { writeFileSync } from 'node:fs';
import { mkdtemp, rm, mkdir, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { attachProfile, desktopWindow } from '../main/window.mjs';
import { sourceOrigin } from '../main/origin.mjs';
import { profileWindow } from './profile-window.mjs';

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
    reveals = 0;
    isDestroyed() {
      return false;
    }
    isMinimized() {
      return false;
    }
    show() {
      this.reveals++;
    }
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

const moduleText = 'void 0;';
async function playerPackage(t, ...scripts) {
  const root = await mkdtemp(join(tmpdir(), 'fury-app-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'player/assets'), { recursive: true });
  const tag = (url) =>
    `<script type="module" crossorigin src="${url}"></script>`;
  const html = scripts.map(tag).join('');
  writeFileSync(join(root, 'player/index.html'), html);
  const files = ['/index.html', ...scripts].map((path, i) => ({
    path,
    url: path,
    type: i ? 'text/javascript' : 'text/html',
    bytes: (i ? moduleText : html).length,
    digest: hash('sha256', i ? moduleText : html),
  }));
  return { root, html, bundle: { target: 'desktop', files } };
}

void test('a broken entry offers one reload after paint and leaves lazy imports to React', async (t) => {
  const entry = '/assets/index-12345678.js';
  const shell = '/assets/shell-abcd1234.js';
  const { root, html, bundle } = await playerPackage(t, entry, shell);
  const { ses, handlers, MockWindow } = sessionStub();
  const events = [];
  const game = desktopWindow(MockWindow, ses, root, bundle, {
    async showMessageBox(_owner, { buttons }) {
      return { response: events.push(buttons) === 1 ? 0 : 1 };
    },
  });
  game.webContents.reload = () => events.push('reload');
  game.close = () => events.push('close');
  const get = (path) => handlers.fury(new Request(sourceOrigin + path));
  const finish = () => game.webContents.emit('did-finish-load');
  assert.equal(await (await get('/')).text(), html);
  assert.equal((await get(entry)).status, 500);
  assert.equal((await get(shell)).status, 500);
  finish();
  await setImmediate();
  assert.deepEqual(events, []);
  game.emit('ready-to-show');
  await setImmediate();
  const buttons = ['Reload game', 'Quit'];
  assert.deepEqual(events, [buttons, 'reload']);
  await get('/index.html');
  writeFileSync(join(root, 'player', entry), moduleText);
  assert.equal((await get(entry)).status, 200);
  assert.equal((await get('/assets/player-87654321.js')).status, 404);
  finish();
  assert.equal((await get(shell)).status, 500);
  finish();
  await setImmediate();
  assert.deepEqual(events, [buttons, 'reload']);
  await get('/');
  writeFileSync(join(root, 'player', shell), 'void 1;');
  assert.equal((await get(shell)).status, 500);
  finish();
  await setImmediate();
  assert.deepEqual(events, [buttons, 'reload', buttons, 'close']);
});

void test('One offline session resolves the local origin and denies external requests, windows, permissions and navigation', async (t) => {
  const { root, bundle } = await playerPackage(t);
  const { ses, handlers, MockWindow } = sessionStub();
  assert.throws(
    () => desktopWindow(MockWindow, ses, root, { ...bundle, target: 'web' }),
    /player/,
  );
  const win = desktopWindow(MockWindow, ses, root, bundle);
  assert.equal(win.options.show, false);
  assert.equal(win.reveals, 0);
  win.emit('ready-to-show');
  assert.equal(win.reveals, 1);
  win.emit('ready-to-show');
  assert.equal(win.reveals, 1);
  for (const reason of ['isDestroyed', 'isMinimized']) {
    const stub = sessionStub();
    const held = desktopWindow(stub.MockWindow, stub.ses, root, bundle);
    held[reason] = () => true;
    held.emit('ready-to-show');
    assert.equal(held.reveals, 0, reason);
  }
  assert.equal(
    win.options.icon,
    join(
      root,
      process.platform === 'win32' ? 'buttercup.ico' : 'buttercup.png',
    ),
  );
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

void test('Big Picture opens fullscreen while a regular Steam controller keeps normal window controls', async (t) => {
  const { root, bundle } = await playerPackage(t, '/assets/index-12345678.js');
  for (const bigPicture of [false, true]) {
    const { ses, MockWindow } = sessionStub();
    const game = desktopWindow(MockWindow, ses, root, bundle, undefined, {
      bigPicture,
    });
    assert.equal(game.options.fullscreen, bigPicture ? true : undefined);
    assert.equal(game.options.show, false);
    assert.equal(game.options.webPreferences.sandbox, true);
    assert.deepEqual(
      game.options.webPreferences.additionalArguments,
      bigPicture ? ['--fury-activity', '--fury-keypad'] : ['--fury-activity'],
    );
  }
});
