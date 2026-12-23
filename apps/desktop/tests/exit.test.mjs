import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { runInNewContext } from 'node:vm';
import { exitLifecycle } from '../src/bootstrap.ts';
import { compilePreload } from '../../../tooling/build/preload.mjs';
import { openStore } from '@kiln/platform';

const source = readFileSync(
  new URL('../main/preload.mjs', import.meta.url),
  'utf8',
);
function preload(argv = []) {
  const ipc = new EventEmitter();
  const sent = [];
  ipc.invoke = async (...args) => {
    sent.push(args);
    return true;
  };
  ipc.send = (...args) => sent.push(args);
  let service;
  const contextBridge = {
    exposeInMainWorld(name, api) {
      assert.equal(name, 'furyProfile');
      service = api;
    },
  };
  const code = compilePreload(source);
  runInNewContext(code, {
    process: { argv },
    require(name) {
      assert.equal(name, 'electron');
      return { ipcRenderer: ipc, contextBridge };
    },
  });
  return { ipc, sent, service };
}

void test('A native close flushes the most recent quiet-period write before confirming, even when already hidden', async () => {
  let finish, visibility;
  const life = exitLifecycle(
    {
      beforeExit(close, change) {
        finish = close;
        visibility = change;
      },
    },
    { drain: async () => true },
  );
  const events = [];
  life.on((event) => events.push(event));
  const values = [];
  const store = openStore(
    { key: 'hud', version: 1, fresh: () => 1, parse: (n) => n, migrate: {} },
    {
      get: () => values.at(-1) ?? null,
      watch: () => () => {},
      set: (_key, text) => {
        values.push(text);
        return 'ok';
      },
    },
    life,
  );
  visibility('hidden');
  store.write(1);
  store.write(2);
  assert.equal(values.length, 1);
  assert.equal(await finish(), true);
  assert.equal(values.length, 2);
  assert.equal(JSON.parse(values[1]).data, 2);
  assert.deepEqual(events, ['hidden', 'pagehide']);
  assert.equal(life.visibility, 'hidden');
  store.close();
});

void test('A rejected close remains suspended until main explicitly returns control to the player', async () => {
  let finish, visibility;
  const life = exitLifecycle(
    {
      beforeExit(close, change) {
        finish = close;
        visibility = change;
      },
    },
    { drain: async () => false },
  );
  const events = [];
  life.on((event) => events.push(event));
  assert.equal(await finish(), false);
  assert.equal(life.visibility, 'hidden');
  assert.deepEqual(events, ['pagehide']);
  visibility('visible');
  assert.equal(life.visibility, 'visible');
  assert.deepEqual(events, ['pagehide', 'visible']);
});

void test('Preload exposes only named profile actions, strips unexpected fields and acknowledges a failed close once', async () => {
  const { ipc, sent, service } = preload();
  assert.deepEqual(Object.keys(service).sort(), [
    'beforeExit',
    'commit',
    'load',
    'retry',
  ]);
  await service.load();
  await service.commit({
    key: 'slot',
    text: 'hello',
    revision: 7,
    channel: 'rpc',
    path: 'foreign',
  });
  const seen = [];
  service.beforeExit(
    async () => false,
    (next) => seen.push(next),
  );
  ipc.emit('profile:visibility', {}, 'yes');
  ipc.emit('profile:visibility', {}, 'hidden');
  assert.deepEqual(seen, ['hidden']);
  await ipc.listeners('profile:finish')[0]({}, 12);
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [
    ['profile:load'],
    ['profile:commit', { key: 'slot', text: 'hello', revision: 7 }],
    ['profile:ready'],
    ['profile:finished', 12, false],
  ]);
});

void test('A failed startup can request one fresh document without selecting a destination or reloading a running game', () => {
  const { service, sent } = preload();
  service.retry('profile:load', 'https://example.org/');
  service.retry();
  assert.deepEqual(sent, [['profile:retry']]);
  const active = preload();
  active.service.beforeExit(
    async () => true,
    () => {},
  );
  active.service.retry();
  assert.deepEqual(active.sent, [['profile:ready']]);
});

void test('The store preload permits coarse presence and no arbitrary IPC channel, paths or account fields', () => {
  const { service, sent } = preload(['--fury-activity']);
  assert.deepEqual(Object.keys(service).sort(), [
    'activity',
    'beforeExit',
    'commit',
    'load',
    'retry',
  ]);
  service.activity('play', 37, 'profile:load', 'untrusted');
  assert.deepEqual(sent, [['profile:activity', 'play', 37]]);
});

void test('The sandbox preload compiles to plain script with a single Electron require and no additional modules', () => {
  const code = compilePreload(source);
  assert.deepEqual(code.match(/\brequire\([^)]+\)/g), ['require("electron")']);
  assert.doesNotMatch(code, /\bimport\b/);
  for (const extra of [
    "import 'node:fs';",
    "import('./other.js')",
    "require('electron')",
    'require(moduleName)',
    'import {',
  ]) {
    assert.throws(() => compilePreload(source + '\n' + extra), /preload/i);
  }
});

void test('the couch keypad forwards four coordinates through one fixed channel with no player text', () => {
  const { service, sent } = preload(['--fury-activity', '--fury-keypad']);
  service.digits(400, 30, 128, 56, 'do not send');
  assert.deepEqual(sent, [['profile:digits', 400, 30, 128, 56]]);
  assert.equal(preload(['--fury-activity']).service.digits, undefined);
});
