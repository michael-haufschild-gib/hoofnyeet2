import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { attachProfile } from '../../main/window.mjs';
import { openDesktopStore } from '../../main/steam.mjs';
import { gameOverlay } from '../../main/steam-display.mjs';
import { secondSteamUser, storeFixture } from '../steam-service.mjs';

function begin(f, os = 'darwin') {
  return openDesktopStore(
    f.app,
    f.manifest,
    f.offline,
    () => f.sdk,
    os,
    f.warn,
  );
}

void test('an offline bundle skips the binding even when Steam is on the machine', () => {
  const f = storeFixture();
  const session = openDesktopStore(f.app, { version: '1.2.3' }, f.offline, () =>
    f.calls('loaded'),
  );
  assert.equal(session.kind, 'offline');
  assert.deepEqual(f.history, []);
});

void test('a Windows Steam restart sets the selected presentation switches before readiness and exits before login', () => {
  const f = storeFixture('legacy');
  f.data.restart = true;
  assert.deepEqual(begin(f, 'win32'), { kind: 'restart' });
  assert.deepEqual(f.history, [
    ['switch', 'in-process-gpu'],
    ['switch', 'disable-direct-composition'],
    ['sdk', join('/example/app', 'steam/sdk')],
    ['restart', 654321],
  ]);
  const g = storeFixture('composition');
  const store = begin(g, 'win32');
  assert.equal(store.kind, 'steam');
  assert.deepEqual(g.events('switch'), [['switch', 'in-process-gpu']]);
  store.client.close();
  assert.deepEqual(g.events('shutdown'), [['shutdown']]);
});

void test('a development override, late install, test App ID or wrong platform refuses to open the store', () => {
  const f = storeFixture();
  f.app.commandLine.hasSwitch = () => true;
  assert.throws(() => begin(f), /installed/);
  const g = storeFixture('legacy');
  assert.throws(() => begin(g), /presenter/);
  g.app.isReady = () => true;
  assert.throws(() => begin(g, 'win32'), /before/);
  const h = storeFixture();
  h.manifest.steam.appId = 480;
  assert.throws(() => begin(h), /app ID/);
  assert.deepEqual([...f.history, ...g.history, ...h.history], []);
});

void test('an unavailable client or mismatched identity offers offline play without granting an account profile', () => {
  for (const fault of [
    { active: false },
    { appId: 99 },
    { steamId: 76561198 },
    { steamId: '0' },
    { steamId: '18446744073709551616' },
  ]) {
    const f = storeFixture();
    Object.assign(f.data, fault);
    assert.deepEqual(begin(f), { kind: 'unavailable' });
    assert.deepEqual(f.events('shutdown'), [['shutdown']]);
    assert.deepEqual(f.events('presence'), []);
  }
  const f = storeFixture();
  const missing = openDesktopStore(
    f.app,
    f.manifest,
    f.offline,
    () => {
      throw new Error('no library');
    },
    'darwin',
    f.warn,
  );
  assert.deepEqual(missing, { kind: 'unavailable' });
  assert.deepEqual(f.events('warning'), [['warning', 'Steam unavailable']]);
});

void test('the native overlay waits for the first document, attaches once, repaints only by request and releases pause when disabled', () => {
  const f = storeFixture();
  const overlay = gameOverlay(f.sdk, 'native', f.warn);
  const edges = [];
  overlay.attach(f.win, (active) => edges.push(active));
  overlay.present();
  f.data.overlay = false;
  f.win.webContents.emit('did-finish-load');
  assert.deepEqual(f.history, []);
  // The new surface is what lets Steam detect a renderer in the first place.
  overlay.present();
  assert.deepEqual(f.history, [['install', 'Hoof & Yeet']]);
  f.data.overlay = true;
  overlay.present();
  overlay.present();
  assert.deepEqual(f.history, [['install', 'Hoof & Yeet']]);
  f.data.paints = true;
  overlay.present();
  f.win.isMinimized = () => true;
  overlay.present();
  f.win.isMinimized = () => false;
  assert.deepEqual(f.events('repaint'), [['repaint']]);
  f.activate(true);
  f.activate(true);
  f.activate(0);
  f.data.overlay = false;
  overlay.present();
  f.activate(false);
  overlay.close();
  f.activate(true);
  assert.deepEqual(edges, [true, false]);
  assert.deepEqual(f.events('off'), [['off']]);
});

void test('a missing native helper never blocks callbacks or makes the window repaint in a loop', () => {
  const f = storeFixture();
  f.data.available = false;
  const events = [];
  const overlay = gameOverlay(f.sdk, 'native', f.warn);
  overlay.attach(f.win, (active) => events.push(active));
  f.win.webContents.emit('did-finish-load');
  for (let i = 0; i < 99; i++) overlay.present();
  assert.deepEqual(f.events('warning'), [
    ['warning', 'Steam overlay helper unavailable'],
  ]);
  assert.deepEqual(f.events('install'), []);
  assert.deepEqual(f.events('repaint'), []);
  f.activate(true);
  f.activate(false);
  assert.deepEqual(events, [true, false]);
  overlay.close();
});

void test('a Windows composition window never starts the native copy, even when a toast asks for a frame', () => {
  for (const mode of ['composition', 'legacy']) {
    const f = storeFixture(mode);
    const layer = gameOverlay(f.sdk, mode, f.warn);
    layer.attach(f.win, () => assert.fail('Unexpected interrupt'));
    f.win.webContents.emit('did-finish-load');
    f.data.paints = true;
    f.data.overlay = false;
    layer.present();
    f.data.overlay = true;
    layer.present();
    assert.deepEqual(f.events('repaint'), [['repaint']]);
    assert.deepEqual(f.events('install'), []);
    layer.close();
  }
});

function bind(t, f) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { client } = begin(f);
  t.after(() => client.close());
  const files = { load: async () => [], close: async () => {} };
  attachProfile(
    f.win,
    f.ipc,
    files,
    { showMessageBox: async (options) => f.calls('notice', options.message) },
    client,
  );
  f.ipc.emit('profile:ready', f.frame);
  return client;
}

void test('a held overlay and minimize form one interruption and the client still receives callbacks behind it', (t) => {
  const f = storeFixture();
  const client = bind(t, f);
  f.activate(true);
  f.win.emit('minimize');
  f.activate(false);
  t.mock.timers.tick(120);
  assert.equal(f.events('pump').length, 4);
  assert.deepEqual(f.events('send'), [
    ['send', 'profile:visibility', 'hidden'],
  ]);
  f.win.emit('restore');
  f.win.emit('blur');
  f.activate(true);
  f.win.emit('hide');
  f.win.emit('show');
  f.activate(false);
  assert.deepEqual(
    f.events('send').map(([, key, v]) => [key, v]),
    ['hidden', 'visible', 'hidden', 'visible'].map((v) => [
      'profile:visibility',
      v,
    ]),
  );
  client.close();
  client.close();
  t.mock.timers.tick(180);
  assert.equal(f.events('pump').length, 4);
  assert.deepEqual(f.events('shutdown'), [['shutdown']]);
  assert.deepEqual(f.events('clear'), [['clear']]);
});

void test('only a trusted main frame can set the allowed display tokens and a changed user closes the original writer', async (t) => {
  const f = storeFixture();
  bind(t, f);
  const present = (state, level, event = f.frame) =>
    f.ipc.emit('profile:activity', event, state, level);
  present('play', 3, { ...f.frame, senderFrame: { ...f.frame.senderFrame } });
  present('title', 110);
  present('boss', -1);
  present('arbitrary', 4);
  present('play', 37);
  present('play', 37);
  present('boss', 37);
  present('watch', 200);
  present('title', 0);
  assert.deepEqual(
    f.events('presence').map((x) => x[2]),
    [
      null,
      '#Fury_Title',
      '37',
      '#Fury_Play',
      '37',
      '#Fury_Boss',
      '200',
      '#Fury_Watch',
      null,
      '#Fury_Title',
    ],
  );
  f.data.steamId = secondSteamUser;
  t.mock.timers.tick(990);
  await nextTurn();
  assert.deepEqual(f.events('hide'), [['hide']]);
  assert.deepEqual(f.events('notice'), [
    ['notice', 'The Steam account changed or became unavailable.'],
  ]);
  assert.deepEqual(f.events('close'), [['close']]);
  assert.deepEqual(f.events('send'), [
    ['send', 'profile:visibility', 'hidden'],
  ]);
  present('play', 41);
  t.mock.timers.tick(330);
  assert.equal(f.events('presence').length, 10);
  assert.equal(f.events('pump').length, 33);
  assert.deepEqual(f.events('clear'), []);
});

// A pending native save can finish after the user has changed Steam accounts.
async function accountChange(t, action) {
  const f = storeFixture();
  const { client } = begin(f);
  t.after(() => client.close());
  const closed = Promise.withResolvers();
  const answered = Promise.withResolvers();
  const warning = Promise.withResolvers();
  const notices = [];
  let original;
  const dialog = {
    async showMessageBox(...args) {
      if (args.length === 1) {
        notices.push(args[0].buttons);
        return answered.promise;
      }
      original = args[1].signal;
      return warning.promise;
    },
  };
  let drains = 0;
  let opens = 0;
  const files = {
    async load() {
      opens++;
      return [];
    },
    close() {
      drains++;
      return closed.promise;
    },
  };
  attachProfile(f.win, f.ipc, client.observe(files), dialog, client);
  f.ipc.emit('profile:ready', f.frame);
  if (action !== 'active')
    f.win.emit('close', { preventDefault: () => f.calls('prevent') });
  if (action === 'discard sheet') {
    f.ipc.emit('profile:finished', f.frame, 1, false);
    assert.equal(original.aborted, false);
  }
  f.data.steamId = secondSteamUser;
  f.win.emit('focus');
  await nextTurn();
  assert.deepEqual(f.events('hide'), [['hide']]);
  assert.deepEqual(notices, [['Close game']]);
  assert.equal(drains, 1);
  if (action === 'discard sheet') assert.equal(original.aborted, true);
  f.win.emit('show');
  f.ipc.emit('profile:finished', f.frame, 1, true);
  warning.resolve({ response: 0 });
  const waitForNotice = action === 'saving';
  (waitForNotice ? closed : answered).resolve();
  await nextTurn();
  assert.deepEqual(f.events('close'), []);
  assert.equal(f.events('hide').length, 2);
  assert.equal(
    f.events('send').some((row) => row[2] === 'visible'),
    false,
  );
  (waitForNotice ? answered : closed).resolve();
  await nextTurn();
  assert.equal(drains, 1);
  assert.throws(
    () => f.handlers.get('profile:load')(f.frame),
    /Profile access denied/,
  );
  assert.equal(opens, 0);
  assert.deepEqual(f.events('clear'), []);
  return f.events('close');
}

void test('switching Steam accounts during play hides the game until the original writer closes', async (t) => {
  assert.deepEqual(await accountChange(t, 'active'), [['close']]);
});

void test('switching Steam accounts during a save keeps the game hidden until the notice closes', async (t) => {
  assert.deepEqual(await accountChange(t, 'saving'), [['close']]);
});

void test('switching Steam accounts cancels the discard prompt and waits for the original writer', async (t) => {
  assert.deepEqual(await accountChange(t, 'discard sheet'), [['close']]);
});

void test('an account switch during offline award reconciliation withholds the loaded profile', async (t) => {
  const f = storeFixture();
  f.data.online = false;
  const { client } = begin(f);
  const files = client.observe({
    async load() {
      const read = f.sdk.getStatus;
      f.sdk.getStatus = () => {
        const prior = read();
        f.data.steamId = secondSteamUser;
        return prior;
      };
      return [{ key: 'hoof-and-yeet:fury', text: 'first player only' }];
    },
    close: async () => {},
  });
  t.after(async () => {
    await files.close();
    client.close();
  });
  await assert.rejects(files.load(), /Profile unavailable/);
  assert.equal(f.events('award').length, 0);
});
