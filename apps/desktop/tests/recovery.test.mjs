import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { localFiles } from '../main/files.mjs';
import { sourceOrigin } from '../main/origin.mjs';
import { attachProfile, desktopWindow } from '../main/window.mjs';

const home = sourceOrigin + '/';
const entry = '/assets/entry-01234567.js';
const html = '<script src="' + entry + '"></script>';
const key = 'hoof-and-yeet:fury';

class Shell extends EventEmitter {
  loads = [];
  sent = [];
  closed = 0;
  shown = 0;
  crashed = false;
  isDestroyed = () => this.closed > 0;
  isMinimized = () => false;
  isFocused = () => true;
  show = () => this.shown++;
  hide = () => this.emit('hide');
  webContents = Object.assign(new EventEmitter(), {
    isCrashed: () => this.crashed,
    send: (...args) => this.sent.push(args),
    setWindowOpenHandler: () => {},
  });
  loadURL(url) {
    const task = Promise.withResolvers();
    this.loads.push({ ...task, url });
    return task.promise;
  }
  navigate() {
    this.crashed = false;
    const sender = this.webContents;
    sender.mainFrame = { url: home };
    sender.emit('did-navigate', {}, home, 200, 'OK');
    return { sender, senderFrame: sender.mainFrame };
  }
  gone() {
    this.crashed = true;
    this.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
  }
  close() {
    let held = false;
    this.emit('close', {
      preventDefault() {
        held = true;
      },
    });
    if (held) return;
    this.closed++;
    this.emit('closed');
  }
}

async function installed(t, store, filesFor = localFiles) {
  const root = await mkdtemp(join(tmpdir(), 'game-reload-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'player'));
  await writeFile(join(root, 'player/index.html'), html);
  const path = '/index.html';
  const files = [
    {
      path,
      url: path,
      bytes: html.length,
      type: 'text/html',
      digest: hash('sha256', html),
    },
  ];
  const boxes = [];
  const notices = [];
  const dialog = {
    showMessageBox(owner, options) {
      if (!options) return Promise.resolve(notices.push(owner.message));
      const { promise, resolve } = Promise.withResolvers();
      boxes.push({ ...options, answer: (response) => resolve({ response }) });
      return promise;
    },
  };
  let route;
  const session = Object.assign(new EventEmitter(), {
    webRequest: { onBeforeRequest() {} },
    protocol: {
      handle(_scheme, fn) {
        route = fn;
      },
    },
    setPermissionCheckHandler() {},
    setPermissionRequestHandler() {},
  });
  const win = desktopWindow(
    Shell,
    session,
    root,
    { target: 'desktop', files },
    dialog,
    store,
  );
  const ipc = new EventEmitter();
  const handlers = new Map();
  ipc.handle = (name, fn) => handlers.set(name, fn);
  const open = attachProfile(win, ipc, filesFor(root), dialog, store);
  const started = open();
  const load = handlers.get('profile:load');
  const commit = handlers.get('profile:commit');
  const get = (suffix) => route(new Request(sourceOrigin + suffix));
  return { win, ipc, started, boxes, notices, load, commit, get, root };
}

async function playing({ win, ipc, started, load }) {
  const frame = win.navigate();
  win.emit('ready-to-show');
  win.loads[0].resolve();
  await started;
  await load(frame);
  ipc.emit('profile:ready', frame);
  return frame;
}

void test('a renderer crash preserves the accepted local revision and gives the replacement exclusive access', async (t) => {
  const game = await installed(t);
  const { win, ipc, boxes, commit, load } = game;
  const old = await playing(game);
  const job = {
    key,
    revision: 1,
    text: JSON.stringify({ version: 1, data: { bestWorlds: 185 } }),
  };
  const writing = commit(old, job);
  win.emit('minimize');
  win.gone();
  win.gone();
  assert.equal(boxes.length, 1);
  assert.deepEqual(boxes[0].buttons, ['Reload game', 'Quit']);
  assert.deepEqual([boxes[0].defaultId, boxes[0].cancelId], [0, 1]);
  assert.match(boxes[0].message, /stopped unexpectedly/);
  assert.throws(() => load(old), /denied/);
  ipc.emit('profile:retry', old);
  boxes[0].answer(0);
  await setImmediate();
  assert.deepEqual(
    win.loads.map((item) => item.url),
    [home, home],
  );
  assert.throws(() => commit(old, job), /denied/);
  const next = win.navigate();
  ipc.emit('profile:ready', old);
  ipc.emit('profile:retry', old);
  assert.throws(() => load(old), /denied/);
  assert.deepEqual(win.sent, [['profile:visibility', 'hidden']]);
  win.loads[1].resolve();
  assert.deepEqual(
    (await load(next)).find((row) => row.key === key),
    job,
  );
  assert.equal((await writing).status, 'ok');
  ipc.emit('profile:ready', next);
  win.emit('restore');
  win.close();
  ipc.emit('profile:finished', old, 1, true);
  await setImmediate();
  assert.equal(win.closed, 0);
  ipc.emit('profile:finished', next, 1, true);
  await setImmediate();
  assert.equal(win.closed, 1);
  assert.deepEqual(win.sent, [
    ['profile:visibility', 'hidden'],
    ['profile:visibility', 'hidden'],
    ['profile:visibility', 'visible'],
    ['profile:finish', 1],
  ]);
});

void test('a crash before first paint offers one local retry and ignores the previous navigation rejection', async (t) => {
  const { win, boxes, started } = await installed(t);
  win.gone();
  assert.equal(win.shown, 0);
  assert.equal(boxes.length, 1);
  boxes[0].answer(0);
  await setImmediate();
  win.loads[0].reject(new Error('retired document'));
  await started;
  assert.equal(win.closed, 0);
  assert.equal(win.loads[1].url, home);
  win.gone();
  win.loads[1].reject(new Error('failed to launch'));
  await setImmediate();
  assert.deepEqual([boxes.length, win.loads.length, win.closed], [1, 2, 1]);
  assert.deepEqual(win.sent, []);
});

void test('a rejected initial document and its process exit share a decision without exposing an empty shell', async (t) => {
  const { win, boxes, started } = await installed(t);
  win.loads[0].reject(new Error('failed navigation'));
  await setImmediate();
  win.gone();
  assert.equal(boxes.length, 1);
  boxes[0].answer(1);
  await started;
  await setImmediate();
  assert.deepEqual([win.shown, win.loads.length, win.closed], [0, 1, 1]);
});

void test('a missing script awaiting first paint cannot issue an old warning after renderer recovery', async (t) => {
  const { win, get, boxes, started } = await installed(t);
  win.navigate();
  assert.equal((await get('/')).status, 200);
  assert.equal((await get(entry)).status, 404);
  win.webContents.emit('did-finish-load');
  win.loads[0].resolve();
  await started;
  assert.equal(boxes.length, 0);
  win.gone();
  assert.equal(boxes.length, 1);
  boxes[0].answer(0);
  await setImmediate();
  win.navigate();
  win.emit('ready-to-show');
  win.loads[1].resolve();
  await setImmediate();
  assert.deepEqual(
    [boxes.length, win.loads.length, win.shown, win.closed],
    [1, 2, 1, 0],
  );
});

void test('a renderer exit during a requested quit drains once and retires any outstanding discard choice', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const phase of ['writing', 'waiting', 'failed']) {
    const game = await installed(t);
    const { win, ipc, boxes, commit, root } = game;
    const owner = await playing(game);
    win.close();
    if (phase === 'waiting') t.mock.timers.tick(30000);
    if (phase === 'failed') ipc.emit('profile:finished', owner, 1, false);
    const job = {
      key,
      revision: 1,
      text: JSON.stringify({ version: 1, data: { bestWorlds: 186 } }),
    };
    const pending = commit(owner, job);
    win.gone();
    win.gone();
    for (const box of boxes) {
      assert.equal(box.signal.aborted, true);
      box.answer(0);
    }
    assert.equal((await pending).status, 'ok');
    t.mock.timers.tick(60000);
    await setImmediate();
    assert.equal(boxes.length, phase === 'writing' ? 0 : 1);
    assert.deepEqual([win.loads.length, win.closed], [1, 1]);
    assert.deepEqual(win.sent, [['profile:finish', 1]]);
    assert.deepEqual(
      (await localFiles(root).load()).find((row) => row.key === key),
      job,
    );
  }
});

void test('closing during a recovery sheet invalidates a late reload decision', async (t) => {
  const game = await installed(t);
  const { win, boxes } = game;
  await playing(game);
  win.gone();
  win.close();
  assert.equal(boxes[0].signal.aborted, true);
  boxes[0].answer(0);
  await setImmediate();
  assert.deepEqual([boxes.length, win.loads.length, win.closed], [1, 1, 1]);
  assert.deepEqual(win.sent, []);
});

void test('a covered replacement gets the current overlay state and cannot reload after its account retires', async (t) => {
  const store = {
    attach(_win, cover, retire) {
      this.cover = cover;
      this.retire = retire;
    },
  };
  const game = await installed(t, store);
  const { win, ipc, notices, boxes } = game;
  await playing(game);
  win.gone();
  store.cover(true);
  boxes[0].answer(0);
  await setImmediate();
  win.loads[1].resolve();
  ipc.emit('profile:ready', win.navigate());
  store.cover(false);
  assert.deepEqual(win.sent, [
    ['profile:visibility', 'hidden'],
    ['profile:visibility', 'visible'],
  ]);
  win.gone();
  const leaving = store.retire();
  boxes[1].answer(0);
  await leaving;
  await setImmediate();
  assert.equal(boxes[1].signal.aborted, true);
  assert.equal(notices.length, 1);
  assert.match(notices[0], /account changed/);
  assert.deepEqual([boxes.length, win.loads.length, win.closed], [2, 2, 1]);
});

void test('a replacement waits for the retired preload read and can retry after that read fails', async (t) => {
  const gate = Promise.withResolvers();
  let reads = 0;
  const filesFor = (root) => {
    const files = localFiles(root);
    return {
      ...files,
      load: () => (++reads === 1 ? gate.promise : files.load()),
    };
  };
  const { win, started, boxes, load } = await installed(t, undefined, filesFor);
  const previous = load(win.navigate());
  win.loads[0].resolve();
  await started;
  win.gone();
  boxes[0].answer(0);
  await setImmediate();
  const restored = load(win.navigate());
  win.loads[1].resolve();
  assert.equal(reads, 1);
  gate.reject(new Error('read failed'));
  await assert.rejects(previous, /read failed/);
  assert.equal((await restored).find((row) => row.key === key).revision, 0);
  assert.equal(reads, 2);
});
