import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  readFile,
  writeFile,
  mkdir,
  link,
  readdir,
  rm,
} from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { localFiles } from '../main/files.mjs';
import { ProfileMirror, readProfile } from '@kiln/platform';
import { diskAccess, diskSettings } from './access.mjs';

const key = 'hoof-and-yeet:fury',
  boot = 'kiln:boot',
  legacy = key + ':v1';
const area = async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'fury-profile-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
};
const text = (coins) => JSON.stringify({ version: 12, data: { coins } });
const queued = (revision, coins) => ({ key, text: text(coins), revision });
const saved = (revision) => ({ status: 'ok', revision });
const empty = () =>
  [key, legacy, boot, key + ':keyboard'].map((key) => ({
    key,
    revision: 0,
    text: null,
  }));
void test('Slow profile loading cannot create a fresh save over an unreadable file', async (t) => {
  const dir = await area(t);
  await mkdir(join(dir, 'progress.kv'));
  await assert.rejects(localFiles(dir).load());
  assert.deepEqual(await readdir(dir), ['progress.kv']);
});
void test('Profile mirror tracks immediate writes and coalesces all queued replacements by key', async () => {
  const writes = [];
  let release;
  const queue = {
    commit: async (job) => {
      writes.push(job);
      if (writes.length === 1)
        await new Promise((ok) => {
          release = ok;
        });
      return saved(job.revision);
    },
  };
  const mirror = new ProfileMirror(queue, empty(), diskAccess(false));
  const statuses = [];
  mirror.observe(() => statuses.push(mirror.status()));
  assert.equal(mirror.set(key, text(1)), 'ok');
  mirror.set(key, text(2));
  mirror.set(key, text(3));
  mirror.set(boot, text(4));
  assert.equal(mirror.get(key), text(3));
  assert.equal(mirror.status(), 'writing');
  release();
  assert.equal(await mirror.drain(), true);
  assert.deepEqual(writes, [
    queued(1, 1),
    queued(3, 3),
    { key: boot, text: text(4), revision: 4 },
  ]);
  assert.deepEqual(statuses, ['writing', 'saved']);
});
void test('An old acknowledgement cannot clear the latest revision or hide a delayed quota error', async () => {
  const answers = [saved(0), { status: 'quota', revision: 1 }, saved(1)];
  const mirror = new ProfileMirror(
    { commit: async () => answers.shift() },
    empty(),
    diskAccess(false),
  );
  mirror.set(key, text(18));
  assert.equal(await mirror.drain(), false);
  assert.equal(mirror.status(), 'blocked');
  assert.equal(await mirror.drain(), false);
  assert.equal(mirror.status(), 'quota');
  assert.equal(mirror.get(key), text(18));
  assert.equal(await mirror.drain(), true);
  assert.equal(mirror.status(), 'saved');
});
void test('A process stopped before acknowledgement recovers the durable revision and no transient write', async (t) => {
  const dir = await area(t),
    store = localFiles(dir);
  assert.deepEqual(await store.commit(queued(1, 4)), saved(1));
  let release;
  const mirror = new ProfileMirror(
    {
      commit: () =>
        new Promise((ok) => {
          release = ok;
        }),
    },
    await store.load(),
    diskAccess(false),
  );
  mirror.set(key, text(88));
  const resumed = new ProfileMirror(
    store,
    await localFiles(dir).load(),
    diskAccess(false),
  );
  assert.equal(resumed.get(key), text(4));
  assert.equal(resumed.set(key, text(9)), 'ok');
  assert.equal(await resumed.drain(), true);
  assert.deepEqual(
    (await store.load()).find((v) => v.key === key),
    queued(2, 9),
  );
  const backup = JSON.parse(
    await readFile(join(dir, 'progress.kv.previous'), 'utf8'),
  );
  assert.equal(backup.text, text(4));
  release({ revision: 2, status: 'blocked' });
  assert.equal(await mirror.drain(), false);
  assert.deepEqual(await store.commit(queued(2, 9)), saved(2));
  assert.equal((await store.commit(queued(2, 8))).status, 'blocked');
  assert.equal((await store.commit(queued(1, 4))).status, 'blocked');
});
void test('A refused replacement leaves both current progress and unrelated profiles intact', async (t) => {
  const a = await area(t),
    b = await area(t);
  const first = localFiles(a),
    second = localFiles(b);
  await first.commit(queued(1, 77));
  const original = await readFile(join(a, 'progress.kv'));
  await mkdir(join(a, 'progress.kv.previous'));
  assert.equal((await first.commit(queued(2, 78))).status, 'blocked');
  assert.deepEqual(await readFile(join(a, 'progress.kv')), original);
  assert.equal((await second.load()).find((v) => v.key === key).text, null);
  assert.equal(
    (await first.commit({ ...queued(3, 10), key: '../oops' })).status,
    'blocked',
  );
  assert.equal(
    (await first.commit({ ...queued(4, 8), key: legacy })).status,
    'blocked',
  );
});
void test('An unusable campaign payload cannot displace a good offline backup through the file bridge', async (t) => {
  const dir = await area(t);
  const file = join(dir, 'progress.kv');
  const previous = file + '.previous';
  const backup = JSON.stringify({ format: 1, revision: 1, text: text(77) });
  await writeFile(previous, backup);
  for (const data of [null, [], false, 'bad', 0, undefined]) {
    const raw =
      data === undefined ? null : JSON.stringify({ version: 12, data });
    const damaged = JSON.stringify({ format: 1, revision: 2, text: raw });
    await writeFile(file, damaged);
    const files = localFiles(dir);
    await files.load();
    assert.equal((await files.commit(queued(3, 1))).status, 'blocked');
    await files.close();
    assert.equal(await readFile(file, 'utf8'), damaged);
    assert.equal(await readFile(previous, 'utf8'), backup);
  }
});

void test('The file bridge rejects invalid incoming campaign data before rotating a healthy copy', async (t) => {
  const dir = await area(t);
  const files = localFiles(dir);
  assert.deepEqual(await files.commit(queued(1, 42)), saved(1));
  for (const data of [null, [], true, 'empty', 4]) {
    const attempt = {
      key,
      revision: 2,
      text: JSON.stringify({ version: 12, data }),
    };
    assert.equal((await files.commit(attempt)).status, 'blocked');
  }
  assert.deepEqual(await readdir(dir), ['progress.kv']);
  assert.equal((await files.load()).find((v) => v.key === key).text, text(42));
  await files.close();
});

void test('A damaged or future durable envelope blocks hydration without replacing its bytes', async (t) => {
  const dir = await area(t),
    store = localFiles(dir);
  for (const raw of ['{', '{"format":2,"revision":2,"text":"newer"}']) {
    await writeFile(join(dir, 'progress.kv'), raw);
    await assert.rejects(store.load());
    assert.equal((await store.commit(queued(1, 2))).status, 'blocked');
    assert.equal(await readFile(join(dir, 'progress.kv'), 'utf8'), raw);
  }
});
void test('Protected gameplay leaves boot writable and never submits blocked progress or legacy data', async () => {
  const records = empty();
  records[0].text = 'unreadable';
  const writes = [];
  const mirror = new ProfileMirror(
    {
      commit: async (job) => {
        writes.push(job);
        return saved(job.revision);
      },
    },
    records,
    diskAccess(true),
  );
  assert.equal(mirror.set(key, text(1)), 'blocked');
  assert.equal(mirror.remove(key), 'blocked');
  assert.equal(mirror.set(legacy, text(3)), 'blocked');
  assert.equal(mirror.get(key), 'unreadable');
  assert.equal(mirror.set(boot, text(0)), 'ok');
  assert.equal(await mirror.drain(), true);
  assert.deepEqual(writes, [{ key: boot, revision: 1, text: text(0) }]);
});

void test('A newer external campaign replacing an earlier revision blocks even a larger in-memory revision', async (t) => {
  const root = await area(t);
  const store = localFiles(root);
  await store.commit(queued(1, 2));
  const mirror = new ProfileMirror(
    store,
    await store.load(),
    diskAccess(false),
  );
  const file = join(root, 'progress.kv');
  const newer = JSON.stringify({
    format: 1,
    revision: 1,
    text: JSON.stringify({ version: 999, data: { coins: 456 } }),
  });
  await writeFile(file, newer);
  mirror.set(key, text(8));
  assert.equal(await mirror.drain(), false);
  assert.equal(mirror.status(), 'blocked');
  assert.equal(await readFile(file, 'utf8'), newer);
  assert.equal(mirror.get(key), text(8));
});
void test('An interrupted replacement stays uncommitted, and a linked temporary file cannot truncate another save', async (t) => {
  const dir = await area(t);
  const other = await area(t);
  const store = localFiles(dir);
  await store.commit(queued(1, 9));
  const file = join(dir, 'progress.kv');
  const foreign = join(other, 'foreign.kv');
  await writeFile(foreign, 'protected');
  await writeFile(file + '.next', 'interrupted');
  const loaded = await localFiles(dir).load();
  assert.equal(loaded.find((entry) => entry.key === key).text, text(9));
  await rm(file + '.next');
  await link(foreign, file + '.next');
  await store.commit(queued(2, 17));
  assert.equal(await readFile(foreign, 'utf8'), 'protected');
  await rm(file);
  await link(foreign, file);
  await assert.rejects(localFiles(dir).load());
  assert.equal((await store.commit(queued(3, 80))).status, 'blocked');
  assert.equal(await readFile(foreign, 'utf8'), 'protected');
});

void test('A partial hydration cannot activate a writer, and a caller cannot replace a protected campaign through IPC', async (t) => {
  const dir = await area(t);
  const files = localFiles(dir);
  const schema = {
    key,
    fresh: () => 0,
    version: 1,
    migrate: {},
    legacy: [{ key: legacy, toV1: JSON.parse }],
    parse: (data) => data.coins,
  };
  assert.throws(
    () => readProfile(files, empty().slice(0, -1), schema, diskSettings),
    /Incomplete/,
  );
  const file = join(dir, 'progress.kv');
  for (const value of [
    '{',
    JSON.stringify({ version: 999, data: { coins: 99 } }),
  ]) {
    const envelope = JSON.stringify({ format: 1, revision: 7, text: value });
    await writeFile(file, envelope);
    const mirror = readProfile(files, await files.load(), schema, diskSettings);
    assert.equal(mirror.set(key, text(50)), 'blocked');
    assert.equal(mirror.remove(key), 'blocked');
    assert.equal((await files.commit(queued(8, 40))).status, 'blocked');
    assert.equal(
      (await files.commit({ key, revision: 9, text: null })).status,
      'blocked',
    );
    assert.equal(await readFile(file, 'utf8'), envelope);
  }
});

void test('A rejected transport leaves the campaign pending, and an explicit retry acknowledges the identical revision', async () => {
  const calls = [];
  const writer = {
    commit: async (job) => {
      calls.push(job);
      if (calls.length === 1) throw new Error('transport interrupted');
      return saved(job.revision);
    },
  };
  const mirror = new ProfileMirror(writer, empty(), diskAccess(false));
  assert.equal(mirror.set(key, text(500)), 'ok');
  assert.equal(await mirror.drain(), false);
  assert.equal(mirror.get(key), text(500));
  assert.equal(mirror.status(), 'blocked');
  assert.equal(await mirror.drain(), true);
  assert.equal(mirror.status(), 'saved');
  assert.deepEqual(calls, [queued(1, 500), queued(1, 500)]);
});
