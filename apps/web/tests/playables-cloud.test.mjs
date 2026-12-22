import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProfileMirror } from '@kiln/platform';
import {
  PLAYABLES_CAMPAIGN_VERSION as current,
  readPlayablesCloud,
} from '../src/playables/cloud.ts';

const campaign = 'hoof-and-yeet:fury';
const legacy = campaign + ':v1';
const boot = 'kiln:boot';
const keys = campaign + ':keyboard';
const empty = [campaign, legacy, boot, keys].map((key) => ({
  key,
  revision: 0,
  text: null,
}));

function record(key, revision, version, data) {
  return { key, revision, text: JSON.stringify({ version, data }) };
}

const progress = record(campaign, 1, current, { best: 500 });
const started = record(boot, 2, 1, { clean: false, token: null, crashes: 0 });
const binding = record(keys, 3, 2, { mouse: { L: 0, R: 2, S: 1, P: 'wheel' } });
const packet = (records) => JSON.stringify({ version: 1, records });

function service(payload = '') {
  return {
    payload,
    writes: [],
    async loadData() {
      return this.payload;
    },
    async saveData(data) {
      this.writes.push(data);
      this.payload = data;
    },
  };
}

function holdSave(game) {
  const entered = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const save = game.saveData.bind(game);
  game.saveData = async (data) => {
    entered.resolve();
    await finish.promise;
    await save(data);
  };
  return { entered, finish };
}

function mirror({ writer, records }) {
  return new ProfileMirror(writer, records, {
    writable: [campaign, keys, boot],
    readOnly: [legacy],
  });
}

async function denied(snapshot, status) {
  assert.equal(snapshot.status, status);
  const profile = mirror(snapshot);
  for (const row of [progress, started, binding]) {
    assert.equal(profile.set(row.key, row.text), 'blocked');
    assert.deepEqual(await snapshot.writer.commit(row), {
      revision: row.revision,
      status: 'blocked',
    });
  }
}

void test('a confirmed empty cloud opens all four keys and a failed read cannot save even after Retry succeeds', async () => {
  const game = service();
  const load = game.loadData.bind(game);
  game.loadData = () => Promise.reject();
  const failed = await readPlayablesCloud(game);
  game.loadData = load;
  const opened = await readPlayablesCloud(game);
  assert.equal(opened.status, 'ready');
  assert.deepEqual(opened.records, empty);
  await denied(failed, 'unavailable');
  assert.deepEqual(game.writes, []);
});

void test('unknown, truncated, duplicate, protected and future cloud data survive boot untouched', async () => {
  const first = (row) => packet([row, ...empty.slice(1)]);
  for (const raw of [
    null,
    ' ',
    'null',
    '{',
    progress.text,
    packet(empty.slice(1)),
    packet([empty[1], ...empty.slice(1)]),
    packet(empty).replace('"version":1', '"version":9'),
    packet(empty).replace('"version":1', '"version":2,"version":1'),
    packet(empty).replace('"version":1', '"extra":1,"version":1'),
    first({ ...progress, key: 'foreign' }),
    first({ ...progress, revision: -1 }),
    first({ ...progress, revision: 1.5 }),
    first({ ...progress, revision: Number.MAX_SAFE_INTEGER + 1 }),
    first({ ...progress, text: '{' }),
    first({ ...progress, text: null }),
    first({ ...progress, blocked: true }),
    first(record(campaign, 0, current + 1, {})),
    first(record(campaign, 0, current, [])),
    packet([progress, empty[1], record(boot, 2, 2, {}), binding]),
    packet([progress, empty[1], started, record(keys, 3, 3, {})]),
  ]) {
    const game = service(raw);
    await denied(await readPlayablesCloud(game), 'protected');
    assert.deepEqual(game.writes, []);
    assert.equal(game.payload, raw);
  }
});

void test('boot and keyboard changes preserve every original campaign byte, legacy record and deleted key revision', async () => {
  const previous = {
    key: campaign,
    revision: 0,
    text: '{ "version":19, "data":{ "best":100, "extra":"🐴" } }',
  };
  const original = {
    key: legacy,
    revision: 0,
    text: '{"best":90,"old":false}',
  };
  const game = service(packet([previous, original, empty[2], empty[3]]));
  const first = await readPlayablesCloud(game);
  const profile = mirror(first);
  assert.equal(profile.get(legacy), original.text);
  assert.equal(profile.remove(legacy), 'blocked');
  assert.equal(profile.set(boot, started.text), 'ok');
  assert.equal(profile.set(keys, binding.text), 'ok');
  assert.equal(await profile.drain(), true);
  assert.equal(profile.remove(keys), 'ok');
  assert.equal(await profile.drain(), true);
  const reopened = await readPlayablesCloud(game);
  assert.deepEqual(reopened.records, [
    previous,
    original,
    { ...started, revision: 1 },
    { key: keys, revision: 3, text: null },
  ]);
});

void test('a delayed save keeps the mirror writing and coalesced key revisions survive out-of-order submission', async () => {
  const game = service();
  const { entered, finish } = holdSave(game);
  const profile = mirror(await readPlayablesCloud(game));
  const latest = record(campaign, 3, current, { best: 950 });
  assert.equal(profile.set(campaign, progress.text), 'ok');
  await entered.promise;
  const waiting = profile.drain();
  profile.set(boot, started.text);
  profile.set(campaign, latest.text);
  assert.equal(profile.status(), 'writing');
  assert.equal(game.payload, '');
  finish.resolve();
  assert.equal(await waiting, true);
  assert.equal(profile.status(), 'saved');
  const reopened = await readPlayablesCloud(game);
  assert.deepEqual(reopened.records, [latest, empty[1], started, empty[3]]);
});

void test('a missed campaign acknowledgement never lets the next boot write restore stale progress', async () => {
  for (const delivered of [false, true]) {
    const game = service();
    const save = game.saveData.bind(game);
    game.saveData = async (data) => {
      if (delivered) game.payload = data;
      throw new Error('Disconnected');
    };
    const { writer } = await readPlayablesCloud(game);
    assert.equal((await writer.commit(progress)).status, 'blocked');
    game.saveData = save;
    assert.equal((await writer.commit(started)).status, 'ok');
    assert.deepEqual(await writer.commit(progress), {
      revision: 1,
      status: 'ok',
    });
    assert.equal(game.writes.length, 1);
    const restored = await readPlayablesCloud(game);
    assert.deepEqual(restored.records, [progress, empty[1], started, empty[3]]);
  }
});

void test('drain retries the same revision after interrupted delivery but never overwrites a changed or unreadable cloud', async () => {
  const game = service();
  const load = game.loadData.bind(game);
  const save = game.saveData.bind(game);
  game.saveData = async (data) => {
    game.payload = data;
    throw new Error('Missing acknowledgement');
  };
  const profile = mirror(await readPlayablesCloud(game));
  profile.set(campaign, progress.text);
  assert.equal(await profile.drain(), false);
  const uncertain = game.payload;
  game.saveData = save;
  game.loadData = () => Promise.reject();
  assert.equal(await profile.drain(), false);
  game.loadData = load;
  game.payload = 'replacement';
  assert.equal(await profile.drain(), false);
  assert.deepEqual(game.writes, []);
  game.payload = uncertain;
  assert.equal(await profile.drain(), true);
  assert.deepEqual(game.writes, [uncertain]);
});

void test('a new read waits for a dispatched save and rejects queued and delayed callbacks from the old owner', async () => {
  const game = service();
  const { entered, finish } = holdSave(game);
  const { writer } = await readPlayablesCloud(game);
  const one = writer.commit(progress);
  const two = writer.commit(started);
  await entered.promise;
  const opening = readPlayablesCloud(game);
  finish.resolve();
  assert.equal((await one).status, 'ok');
  assert.equal((await two).status, 'blocked');
  const current = await opening;
  assert.deepEqual(current.records, [progress, ...empty.slice(1)]);
  assert.equal((await writer.commit(binding)).status, 'blocked');
  assert.equal(game.writes.length, 1);
});

void test('a late successful first read cannot replace the profile from a newer retry', async () => {
  const game = service(packet([progress, ...empty.slice(1)]));
  const load = game.loadData.bind(game);
  const first = Promise.withResolvers();
  const issued = Promise.withResolvers();
  game.loadData = () => {
    issued.resolve();
    return first.promise;
  };
  const stale = readPlayablesCloud(game);
  await issued.promise;
  game.loadData = load;
  const newest = await readPlayablesCloud(game);
  first.resolve('');
  await denied(await stale, 'unavailable');
  assert.deepEqual(newest.records[0], progress);
  assert.deepEqual(game.writes, []);
});

void test('cloud writes reject conflicting, stale and illegal records and acknowledge an exact repeat once', async () => {
  const game = service();
  const { writer } = await readPlayablesCloud(game);
  assert.equal((await writer.commit(binding)).status, 'ok');
  for (const job of [
    { ...binding, revision: 2 },
    { ...binding, text: null },
    { ...progress, revision: 0 },
    { ...progress, text: null },
    { ...progress, key: legacy },
    { ...started, text: null },
    record(campaign, 4, current - 1, {}),
    record(campaign, 4, current + 1, {}),
    record(keys, 4, 1, {}),
    record(boot, 4, 2, {}),
    { ...progress, text: `{"version":${current},"data":{"value":"\uD800"}}` },
  ])
    assert.equal((await writer.commit(job)).status, 'blocked');
  assert.equal((await writer.commit(binding)).status, 'ok');
  assert.equal(game.writes.length, 1);
});

void test('the complete wire envelope must stay below three MiB in UTF-16 and UTF-8', async () => {
  const game = service();
  const { writer } = await readPlayablesCloud(game);
  const padded = (value) => record(campaign, 1, current, { value });
  const wire = (row) => packet([row, ...empty.slice(1)]);
  const limit = 3 * 1024 * 1024;
  const room = limit / 2 - wire(padded('')).length;
  const exact = padded('a'.repeat(room));
  const multibyte = padded('鳩'.repeat(limit / 3));
  assert.equal(wire(exact).length * 2, limit);
  assert.equal((await writer.commit(exact)).status, 'quota');
  assert.equal((await writer.commit(multibyte)).status, 'quota');
  assert.deepEqual(game.writes, []);
  assert.equal(
    (await writer.commit(padded('a'.repeat(room - 1)))).status,
    'ok',
  );
  assert.equal(game.payload.length * 2, limit - 2);
});

void test('a rejected cloud quota never reports saved until the failed revision reaches the SDK', async () => {
  const game = service();
  const save = game.saveData.bind(game);
  game.saveData = () => Promise.reject({ errorType: 'SIZE_LIMIT_EXCEEDED' });
  const profile = mirror(await readPlayablesCloud(game));
  profile.set(campaign, progress.text);
  assert.equal(await profile.drain(), false);
  assert.equal(profile.status(), 'quota');
  assert.equal(game.payload, '');
  game.saveData = save;
  assert.equal(await profile.drain(), true);
  assert.equal(profile.status(), 'saved');
  assert.deepEqual(JSON.parse(game.payload).records[0], progress);
});
