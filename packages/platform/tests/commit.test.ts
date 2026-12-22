import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { openStore, STORE_QUIET_MS } from '../src/store.ts';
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

function refuseWrites(t: TestContext, memory: Pick<Storage, 'setItem'>) {
  return t.mock.method(memory, 'setItem', () => {
    throw new DOMException('full', 'QuotaExceededError');
  });
}

void test('flushing a failed commit merges a missed peer save once before writing the held edit', (t) => {
  const { kv, life, items, fake, otherTab } = page(t, {
    [SCHEMA.key]: saved(2),
  });
  const { store, heard } = heardStore(kv, life);
  const writes = refuseWrites(t, fake.memory);
  const result = store.commit(
    ({ coins }) => ({ coins: coins + 1 }),
    (before, held, latest) => ({
      coins: latest.coins + held.coins - before.coins,
    }),
  );
  assert.equal(result, 'quota');
  writes.mock.restore();
  items.set(SCHEMA.key, saved(8));
  store.flush();
  assert.equal(items.get(SCHEMA.key), saved(9));
  assert.deepEqual(heard, [{ coins: 9 }]);
  otherTab(saved(12));
  assert.deepEqual(store.read(), { coins: 12 });
  store.close();
  assert.equal(items.get(SCHEMA.key), saved(12));
});

void test('pagehide stores a commit after access returns without waiting for another edit', (t) => {
  const { kv, life, items, fake } = page(t, { [SCHEMA.key]: saved(1) });
  const { store } = heardStore(kv, life);
  fake.memory.failure = new DOMException('denied', 'SecurityError');
  assert.equal(
    store.commit(() => ({ coins: 2 })),
    'blocked',
  );
  fake.memory.failure = null;
  fake.fire('pagehide', { persisted: true });
  assert.equal(items.get(SCHEMA.key), saved(2));
  store.close();
});

void test('a refused opening read cannot promote a legacy key over the current save', (t) => {
  const { kv, life, items, fake } = page(t, {
    [SCHEMA.key]: saved(41),
    'old-gold': '6',
  });
  const get = fake.memory.getItem.bind(fake.memory);
  fake.memory.getItem = (key) => {
    fake.memory.getItem = get;
    throw new DOMException(key, 'SecurityError');
  };
  const { store, heard } = heardStore(kv, life);
  assert.equal(items.get(SCHEMA.key), saved(41));
  assert.equal(
    store.commit(({ coins }) => ({ coins: coins + 1 })),
    'ok',
  );
  assert.deepEqual(heard, [{ coins: 41 }]);
  assert.equal(items.get(SCHEMA.key), saved(42));
  store.close();
});

void test('a peer save arriving during a commit is reconciled once at the final read', (t) => {
  const { kv, life, items } = page(t, { [SCHEMA.key]: saved(3) });
  const { store, heard } = heardStore(kv, life);
  const result = store.commit(
    ({ coins }) => {
      items.set(SCHEMA.key, saved(9));
      return { coins: coins + 2 };
    },
    (before, held, latest) => ({
      coins: latest.coins + held.coins - before.coins,
    }),
  );
  assert.equal(result, 'ok');
  assert.deepEqual(heard, [{ coins: 11 }]);
  assert.equal(items.get(SCHEMA.key), saved(11));
  store.close();
});

void test('an edit losing a race to another tab reports blocked unless its value was stored', (t) => {
  const { kv, life, items } = page(t);
  const { store, heard } = heardStore(kv, life);
  const race = (peer: number) =>
    store.commit(() => {
      items.set(SCHEMA.key, saved(peer));
      return { coins: 8 };
    });
  assert.equal(race(7), 'blocked');
  assert.equal(items.get(SCHEMA.key), saved(7));
  assert.equal(race(8), 'ok');
  assert.deepEqual(heard, [{ coins: 7 }, { coins: 8 }]);
  store.close();
});

void test('a failed direct write adopts a missed peer save on pagehide before the next commit', (t) => {
  const { kv, life, items, fake } = page(t, { [SCHEMA.key]: saved(2) });
  const { store, heard } = heardStore(kv, life);
  const writes = refuseWrites(t, fake.memory);
  assert.equal(store.write({ coins: 3 }), 'quota');
  writes.mock.restore();
  items.set(SCHEMA.key, saved(10));
  fake.fire('pagehide', { persisted: true });
  assert.deepEqual(heard, [{ coins: 10 }]);
  assert.equal(items.get(SCHEMA.key), saved(10));
  store.commit(({ coins }) => ({ coins: coins + 1 }));
  assert.equal(items.get(SCHEMA.key), saved(11));
  store.close();
});

void test('a legacy key with higher priority and equal text is decoded once before a settings edit', (t) => {
  const { kv, life, items, fake } = page(t, { 'old-gold': '6' });
  const writes = refuseWrites(t, fake.memory);
  const decoded: string[] = [];
  const source = (key: string, bonus: number) => ({
    key,
    toV1(raw: string) {
      decoded.push(key);
      return { gold: Number(raw) + bonus };
    },
  });
  const legacy = [source('gold', 10), source('old-gold', 0)];
  const store = openStore({ ...SCHEMA, legacy }, kv, life);
  fake.fire('pageshow', { persisted: true });
  items.set('gold', '6');
  fake.fire('storage', {
    key: 'gold',
    newValue: '6',
    storageArea: fake.memory,
  });
  assert.deepEqual(store.read(), { coins: 16 });
  writes.mock.restore();
  assert.equal(
    store.commit(({ coins }) => ({ coins: coins + 1 })),
    'ok',
  );
  items.set('gold', '9');
  fake.fire('pageshow', { persisted: true });
  assert.deepEqual(decoded, ['old-gold', 'gold']);
  assert.equal(items.get(SCHEMA.key), saved(17));
  store.close();
});

void test('a removed legacy source cancels the pending upgrade on flush', (t) => {
  const { kv, life, items, fake } = page(t, { 'old-gold': '8' });
  const writes = refuseWrites(t, fake.memory);
  const { store, heard } = heardStore(kv, life);
  writes.mock.restore();
  items.delete('old-gold');
  store.flush();
  assert.deepEqual(heard, [{ coins: 0 }]);
  store.close();
  assert.equal(items.size, 0);
});
