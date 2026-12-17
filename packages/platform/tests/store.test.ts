import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createScope, encodeSave, type SaveSchema } from '@kiln/core';
import { webKv } from '../src/kv.ts';
import { webLifecycle } from '../src/lifecycle.ts';
import { openStore, STORE_QUIET_MS } from '../src/store.ts';
import { FakePage } from './support/page.ts';

interface Coins {
  readonly coins: number;
}

/** Version 2 saves coins; version 1 called them gold; the oldest build kept a bare number under 'old-gold'. */
const SCHEMA: SaveSchema<Coins> = {
  key: 'test:save',
  version: 2,
  fresh: () => ({ coins: 0 }),
  parse: (raw) => {
    const coins: unknown =
      typeof raw === 'object' && raw !== null ? Reflect.get(raw, 'coins') : 0;
    return { coins: typeof coins === 'number' ? coins : 0 };
  },
  migrate: {
    1: (prev) => ({
      coins:
        typeof prev === 'object' && prev !== null
          ? Reflect.get(prev, 'gold')
          : 0,
    }),
  },
  legacy: [{ key: 'old-gold', toV1: (raw) => ({ gold: Number(raw) }) }],
};

/** A store opened on `kv` and `life`, and every save its external() listener heard. */
function heardStore(
  kv: Parameters<typeof openStore>[1],
  life: Parameters<typeof openStore>[2],
) {
  const store = openStore(SCHEMA, kv, life);
  const heard: Coins[] = [];
  store.external((value) => heard.push(value));
  return { store, heard };
}

/** The text a version-2 build stores for `coins`. */
const saved = (coins: number) => encodeSave(SCHEMA, { coins });

/** A page with `stored` in localStorage, its kv and lifecycle, and mock timers. */
function page(t: TestContext, stored: Readonly<Record<string, string>> = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fake = new FakePage();
  for (const [key, text] of Object.entries(stored))
    fake.memory.items.set(key, text);
  const scope = createScope('test');
  const kv = webKv(fake, scope);
  const life = webLifecycle(fake, scope);
  /** Another tab stores `text` under the schema's key (null removes it). */
  const otherTab = (text: string | null) => {
    if (text === null) fake.memory.items.delete(SCHEMA.key);
    else fake.memory.items.set(SCHEMA.key, text);
    fake.fire('storage', {
      key: SCHEMA.key,
      newValue: text,
      storageArea: fake.memory,
    });
  };
  return { fake, kv, life, otherTab, items: fake.memory.items };
}

/** A page whose store has stored { coins: 1 } and has { coins: 2 } waiting for its quiet time to end. */
function waiting(t: TestContext) {
  const tab = page(t);
  const { store, heard } = heardStore(tab.kv, tab.life);
  store.write({ coins: 1 });
  store.write({ coins: 2 });
  return { ...tab, store, heard };
}

void test('an empty store opens fresh without writing, and its first write is stored at once and answers ok', (t) => {
  const { kv, life, items } = page(t);
  const store = openStore(SCHEMA, kv, life);
  assert.deepEqual(store.opened, {
    from: 'fresh',
    value: { coins: 0 },
    why: 'empty',
    detail: '',
  });
  assert.equal(items.size, 0);
  assert.equal(store.write({ coins: 3 }), 'ok');
  assert.equal(items.get(SCHEMA.key), saved(3));
});

void test('writes within the quiet time after a stored one are gathered and only the newest is stored when it ends', (t) => {
  const { kv, life, items } = page(t);
  const store = openStore(SCHEMA, kv, life);
  store.write({ coins: 1 });
  assert.equal(store.write({ coins: 2 }), 'ok');
  store.write({ coins: 3 });
  assert.deepEqual(store.read(), { coins: 3 });
  assert.equal(items.get(SCHEMA.key), saved(1));
  t.mock.timers.tick(STORE_QUIET_MS - 1);
  assert.equal(items.get(SCHEMA.key), saved(1));
  t.mock.timers.tick(1);
  assert.equal(items.get(SCHEMA.key), saved(3));
  t.mock.timers.tick(STORE_QUIET_MS);
  assert.equal(store.write({ coins: 4 }), 'ok');
  assert.equal(items.get(SCHEMA.key), saved(4));
});

void test('a write still waiting is stored at once when the page turns hidden, at pagehide and at flush()', (t) => {
  const { fake, kv, life, items } = page(t);
  const store = openStore(SCHEMA, kv, life);
  store.write({ coins: 1 });
  store.write({ coins: 2 });
  fake.setVisibility('hidden');
  assert.equal(items.get(SCHEMA.key), saved(2));
  store.write({ coins: 3 });
  fake.fire('pagehide', { persisted: true });
  assert.equal(items.get(SCHEMA.key), saved(3));
  store.write({ coins: 4 });
  store.flush();
  assert.equal(items.get(SCHEMA.key), saved(4));
});

void test('a version 1 save is migrated, written back under the key at open, and read as the new version', (t) => {
  const { kv, life, items } = page(t, {
    [SCHEMA.key]: JSON.stringify({ version: 1, data: { gold: 9 } }),
  });
  const store = openStore(SCHEMA, kv, life);
  assert.equal(store.opened.from, 'migrated');
  assert.deepEqual(store.read(), { coins: 9 });
  assert.equal(items.get(SCHEMA.key), saved(9));
});

void test('a legacy key is read when the key holds nothing, written back under the key, and itself left untouched', (t) => {
  const { kv, life, items } = page(t, { 'old-gold': '12' });
  const store = openStore(SCHEMA, kv, life);
  assert.deepEqual(store.opened, {
    from: 'legacy',
    value: { coins: 12 },
    key: 'old-gold',
  });
  assert.equal(items.get(SCHEMA.key), saved(12));
  assert.equal(items.get('old-gold'), '12');
});

void test('a save from a newer build is never written over: writes stay in memory and answer blocked', (t) => {
  const newer = JSON.stringify({ version: 3, data: { coins: 50 } });
  const { kv, life, items } = page(t, { [SCHEMA.key]: newer });
  const store = openStore(SCHEMA, kv, life);
  assert.equal(store.opened.from === 'fresh' && store.opened.why, 'newer');
  assert.equal(store.write({ coins: 1 }), 'blocked');
  store.flush();
  store.close();
  assert.deepEqual(store.read(), { coins: 1 });
  assert.equal(items.get(SCHEMA.key), newer);
});

void test('while storage refuses writes the save lives on in memory, each write answers how storing went, and the quiet time retries', (t) => {
  const { fake, kv, life } = page(t);
  const store = openStore(SCHEMA, kv, life);
  fake.memory.failure = new DOMException('full', 'QuotaExceededError');
  assert.equal(store.write({ coins: 1 }), 'quota');
  assert.equal(store.write({ coins: 2 }), 'quota');
  assert.deepEqual(store.read(), { coins: 2 });
  fake.memory.failure = null;
  t.mock.timers.tick(STORE_QUIET_MS);
  assert.equal(fake.memory.items.get(SCHEMA.key), saved(2));
  assert.equal(store.write({ coins: 3 }), 'ok');
  t.mock.timers.tick(STORE_QUIET_MS);
  assert.equal(fake.memory.items.get(SCHEMA.key), saved(3));
});

void test('a store on a page without localStorage opens fresh, keeps its writes in memory and answers unavailable', (t) => {
  const { fake } = page(t);
  fake.storage = null;
  const scope = createScope('bare');
  const store = openStore(
    SCHEMA,
    webKv(fake, scope),
    webLifecycle(fake, scope),
  );
  assert.equal(store.opened.from, 'fresh');
  assert.equal(store.write({ coins: 5 }), 'unavailable');
  assert.deepEqual(store.read(), { coins: 5 });
});

void test('a save another tab stores is adopted: read() returns it and external listeners hear it once', (t) => {
  const { kv, life, otherTab } = page(t, { [SCHEMA.key]: saved(1) });
  const { store, heard } = heardStore(kv, life);
  otherTab(saved(7));
  otherTab(saved(7));
  assert.deepEqual(store.read(), { coins: 7 });
  assert.deepEqual(heard, [{ coins: 7 }]);
});

void test('a write waiting here wins over another tab: it is stored at once and the other save is not adopted', (t) => {
  const { store, heard, otherTab, items } = waiting(t);
  otherTab(saved(7));
  assert.equal(items.get(SCHEMA.key), saved(2));
  assert.deepEqual(store.read(), { coins: 2 });
  assert.deepEqual(heard, []);
});

void test('a waiting write equal to the one stored before still wins over another tab: it is stored over the other save at once', (t) => {
  const { kv, life, otherTab, items } = page(t);
  const { store, heard } = heardStore(kv, life);
  store.write({ coins: 1 });
  store.write({ coins: 1 });
  otherTab(saved(7));
  assert.equal(items.get(SCHEMA.key), saved(1));
  assert.deepEqual(store.read(), { coins: 1 });
  t.mock.timers.tick(STORE_QUIET_MS);
  otherTab(saved(8));
  assert.deepEqual(heard, [{ coins: 8 }]);
  assert.equal(store.write({ coins: 1 }), 'ok');
  assert.equal(items.get(SCHEMA.key), saved(1));
});

void test('another tab storing a newer build save, or corrupt text, is not adopted, and the newer one is never written over', (t) => {
  const { kv, life, otherTab, items } = page(t, { [SCHEMA.key]: saved(1) });
  const { store, heard } = heardStore(kv, life);
  otherTab('{not json');
  assert.deepEqual(store.read(), { coins: 1 });
  const newer = JSON.stringify({ version: 3, data: {} });
  otherTab(newer);
  assert.equal(store.write({ coins: 2 }), 'blocked');
  assert.equal(items.get(SCHEMA.key), newer);
  assert.deepEqual(heard, []);
});

void test('a newer build save another tab stores while a write waits here is never written over: the waiting write is dropped and later writes answer blocked', (t) => {
  const { store, heard, otherTab, items } = waiting(t);
  const newer = JSON.stringify({ version: 3, data: { coins: 50, gems: 9 } });
  otherTab(newer);
  assert.equal(items.get(SCHEMA.key), newer);
  assert.equal(store.write({ coins: 3 }), 'blocked');
  t.mock.timers.tick(STORE_QUIET_MS);
  store.flush();
  store.close();
  assert.equal(items.get(SCHEMA.key), newer);
  assert.deepEqual(store.read(), { coins: 3 });
  assert.deepEqual(heard, []);
});

void test('a newer build save found when the page shows again, with a write waiting here, is never written over', (t) => {
  const { fake, kv, life, items } = page(t);
  const store = openStore(SCHEMA, kv, life);
  store.write({ coins: 1 });
  fake.setVisibility('hidden');
  store.write({ coins: 2 });
  const newer = JSON.stringify({ version: 3, data: { coins: 50 } });
  items.set(SCHEMA.key, newer);
  fake.setVisibility('visible');
  assert.equal(items.get(SCHEMA.key), newer);
  t.mock.timers.tick(STORE_QUIET_MS);
  fake.setVisibility('hidden');
  assert.equal(store.write({ coins: 3 }), 'blocked');
  store.close();
  assert.equal(items.get(SCHEMA.key), newer);
});

void test('another tab removing the save is adopted as a fresh one, and a missed change is picked up when the page shows again', (t) => {
  const { fake, kv, life, otherTab } = page(t, { [SCHEMA.key]: saved(4) });
  const { store, heard } = heardStore(kv, life);
  otherTab(null);
  assert.deepEqual(store.read(), { coins: 0 });
  fake.memory.items.set(SCHEMA.key, saved(8));
  fake.setVisibility('hidden');
  fake.setVisibility('visible');
  fake.memory.items.set(SCHEMA.key, saved(9));
  fake.fire('pageshow', { persisted: true });
  assert.deepEqual(heard, [{ coins: 0 }, { coins: 8 }, { coins: 9 }]);
});

void test('close() stores the waiting write, cancels the quiet time and stops hearing other tabs and the page', (t) => {
  const { store, heard, fake, otherTab, items } = waiting(t);
  store.close();
  assert.equal(items.get(SCHEMA.key), saved(2));
  otherTab(saved(5));
  fake.setVisibility('hidden');
  t.mock.timers.tick(STORE_QUIET_MS);
  assert.deepEqual(heard, []);
  assert.deepEqual(store.read(), { coins: 2 });
});

void test('after close() a write stays in memory, stores nothing, starts no quiet time and answers blocked', (t) => {
  const { kv, life, items } = page(t);
  const store = openStore(SCHEMA, kv, life);
  store.write({ coins: 1 });
  store.close();
  assert.equal(store.write({ coins: 2 }), 'blocked');
  assert.equal(store.write({ coins: 3 }), 'blocked');
  t.mock.timers.tick(STORE_QUIET_MS);
  store.flush();
  assert.equal(items.get(SCHEMA.key), saved(1));
  assert.deepEqual(store.read(), { coins: 3 });
});
