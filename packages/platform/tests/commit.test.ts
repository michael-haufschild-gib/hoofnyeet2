import assert from 'node:assert/strict';
import test from 'node:test';
import { STORE_QUIET_MS } from '../src/store.ts';
import {
  type Coins,
  SCHEMA,
  heardStore,
  saved,
  page,
  waiting,
} from './support/coins.ts';

void test('a commit reads a missed change and writes over the latest value inside the quiet time', (t) => {
  const { kv, life, items, fake } = page(t, { [SCHEMA.key]: saved(1) });
  const { store, heard } = heardStore(kv, life);
  const add = ({ coins }: Coins) => ({ coins: coins + 1 });
  assert.equal(store.commit(add), 'ok');
  assert.equal(items.get(SCHEMA.key), saved(2));
  items.set(SCHEMA.key, saved(7));
  assert.equal(store.commit(add), 'ok');
  assert.equal(items.get(SCHEMA.key), saved(8));
  assert.deepEqual(store.read(), { coins: 8 });
  assert.deepEqual(heard, [{ coins: 7 }]);
  items.set(SCHEMA.key, saved(12));
  fake.setVisibility('hidden');
  fake.fire('pagehide', { persisted: true });
  t.mock.timers.tick(STORE_QUIET_MS);
  store.close();
  assert.equal(items.get(SCHEMA.key), saved(12));
});

void test('committing over a missed newer build keeps the edit in memory and the newer save on disk', (t) => {
  const { kv, life, items } = page(t);
  const { store, heard } = heardStore(kv, life);
  const newer = JSON.stringify({ version: 3, data: { coins: 66 } });
  store.commit(() => ({ coins: 2 }));
  items.set(SCHEMA.key, newer);
  assert.equal(
    store.commit(({ coins }) => ({ coins: coins + 1 })),
    'blocked',
  );
  assert.deepEqual(store.read(), { coins: 3 });
  assert.deepEqual(heard, []);
  t.mock.timers.tick(STORE_QUIET_MS);
  store.close();
  assert.equal(items.get(SCHEMA.key), newer);
});

void test('committing when storage refuses access keeps the last known coins and retries from memory', (t) => {
  const { kv, life, items, fake } = page(t, { [SCHEMA.key]: saved(7) });
  const { store } = heardStore(kv, life);
  const add = ({ coins }: Coins) => ({ coins: coins + 1 });
  fake.memory.failure = new DOMException('denied', 'SecurityError');
  assert.equal(store.commit(add), 'blocked');
  assert.deepEqual(store.read(), { coins: 8 });
  fake.memory.failure = null;
  assert.equal(store.commit(add), 'ok');
  assert.equal(items.get(SCHEMA.key), saved(9));
  store.close();
  assert.equal(store.commit(add), 'blocked');
  assert.equal(items.get(SCHEMA.key), saved(9));
});

void test('a delayed event for the save used by a commit leaves the resulting value current', (t) => {
  const { kv, life, items, fake } = page(t, { [SCHEMA.key]: saved(1) });
  const { store, heard } = heardStore(kv, life);
  items.set(SCHEMA.key, saved(7));
  store.commit(({ coins }) => ({ coins: coins + 1 }));
  fake.fire('storage', {
    key: SCHEMA.key,
    newValue: saved(7),
    storageArea: fake.memory,
  });
  assert.deepEqual(store.read(), { coins: 8 });
  assert.deepEqual(heard, [{ coins: 7 }]);
});

void test('a waiting write whose newer-build notification was missed still leaves the newer save intact', (t) => {
  const { store, items } = waiting(t);
  const newer = JSON.stringify({ version: 3, data: { coins: 77 } });
  items.set(SCHEMA.key, newer);
  t.mock.timers.tick(STORE_QUIET_MS);
  assert.equal(items.get(SCHEMA.key), newer);
  assert.equal(store.write({ coins: 3 }), 'blocked');
});

void test('a denied restore keeps a failed edit while a confirmed removal still resets it', (t) => {
  const { kv, life, items, fake } = page(t, { [SCHEMA.key]: saved(7) });
  const { store, heard } = heardStore(kv, life);
  fake.memory.failure = new DOMException('denied', 'SecurityError');
  fake.setVisibility('hidden');
  fake.setVisibility('visible');
  assert.deepEqual(store.read(), { coins: 7 });
  assert.equal(
    store.commit(() => ({ coins: 8 })),
    'blocked',
  );
  fake.fire('pageshow', { persisted: true });
  assert.deepEqual(store.read(), { coins: 8 });
  assert.deepEqual(heard, []);
  fake.memory.failure = null;
  items.delete(SCHEMA.key);
  fake.fire('pageshow', { persisted: true });
  assert.deepEqual(store.read(), { coins: 0 });
  assert.deepEqual(heard, [{ coins: 0 }]);
});

void test('a settings edit while reads alone are denied cannot overwrite a checkpoint it never saw', (t) => {
  const { kv, life, items, fake } = page(t, { [SCHEMA.key]: saved(2) });
  const { store } = heardStore(kv, life);
  items.set(SCHEMA.key, saved(99));
  const readable = fake.memory.getItem.bind(fake.memory);
  fake.memory.getItem = () => {
    throw new DOMException('denied', 'SecurityError');
  };
  const next = ({ coins }: Coins) => ({ coins: coins + 1 });
  assert.equal(store.commit(next), 'blocked');
  assert.deepEqual(store.read(), { coins: 3 });
  assert.equal(items.get(SCHEMA.key), saved(99));
  fake.memory.getItem = readable;
  assert.equal(store.commit(next), 'ok');
  assert.equal(items.get(SCHEMA.key), saved(100));
});

void test('a delayed checkpoint notification while the save is already cleared leaves the fresh start intact', (t) => {
  const { kv, life, fake } = page(t);
  const { store, heard } = heardStore(kv, life);
  fake.fire('storage', {
    key: SCHEMA.key,
    newValue: saved(5),
    storageArea: fake.memory,
  });
  assert.deepEqual(store.read(), { coins: 0 });
  assert.deepEqual(heard, []);
});
