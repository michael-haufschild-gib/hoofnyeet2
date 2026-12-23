import assert from 'node:assert/strict';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ProfileMirror } from '@kiln/platform';
import { steamFiles } from '../../main/cloud.mjs';
import { localFiles } from '../../main/files.mjs';
import { diskAccess, diskSettings } from '../access.mjs';

const key = 'hoof-and-yeet:fury';
const legacy = key + ':v1';
const musicOff = { music: false, effects: true };
const effectsOff = { music: true, effects: false };
const enabled = { music: true, effects: true };
const campaign = {
  best: 810,
  coins: 32,
  tutorialDone: true,
  daily: { day: '2026-12-01', score: 217 },
  feats: ['silver'],
  run: { seed: 22, stop: 18, tries: 3, tally: { score: 501 } },
  demolition: [{ ticks: 382 }],
};
const encode = (data, version = 20) => JSON.stringify({ version, data });
const job = (revision, data, sound) => ({
  key,
  revision,
  text: encode({ ...data, ...sound }),
});
const ok = (revision) => ({ revision, status: 'ok' });
const bytes = (dir, name = 'progress.kv') => readFile(join(dir, name), 'utf8');
const disk = async (dir, name) => JSON.parse(await bytes(dir, name));
const sync = (a, b) => copyFile(join(a, 'progress.kv'), join(b, 'progress.kv'));

async function machine(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fury-auto-cloud-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = steamFiles(dir);
  const rows = await files.load();
  return { dir, files, rows };
}

async function loaded(files, id = key) {
  return (await files.load()).find((row) => row.key === id);
}

void test('Steam presents four known records and keeps both boot and key changes off the cloud path', async (t) => {
  const { dir, files, rows } = await machine(t);
  assert.deepEqual(
    rows.map((row) => row.key),
    [key, legacy, ...diskSettings],
  );
  const mirror = new ProfileMirror(files, rows, diskAccess(false));
  for (const name of diskSettings)
    assert.equal(mirror.set(name, encode({ x: 1 }, 1)), 'ok');
  assert.equal(await mirror.drain(), true);
  assert.equal(mirror.remove(diskSettings[1]), 'ok');
  assert.equal(await mirror.drain(), true);
  assert.deepEqual((await readdir(dir)).sort(), [
    'boot.kv',
    'keyboard.kv',
    'keyboard.kv.previous',
  ]);
  for (const id of ['sound.kv', key + ':sound', legacy, Symbol('sound')])
    assert.equal(
      (await files.commit({ ...job(4, {}, musicOff), key: id })).status,
      'blocked',
    );
  assert.deepEqual(await localFiles(dir).load(), await files.load());
});

void test('Two computers exchange only progress and retain opposite audio settings after a lower revision arrives', async (t) => {
  const a = await machine(t);
  const b = await machine(t);
  assert.deepEqual(await a.files.commit(job(1, campaign, musicOff)), ok(1));
  assert.deepEqual(await disk(a.dir), {
    format: 1,
    revision: 1,
    text: encode(campaign),
  });
  await sync(a.dir, b.dir);
  assert.deepEqual(await loaded(b.files), job(1, campaign, enabled));
  const first = await bytes(b.dir);
  assert.deepEqual(await b.files.commit(job(70, campaign, effectsOff)), ok(70));
  assert.equal(await bytes(b.dir), first);
  assert.deepEqual((await readdir(b.dir)).sort(), ['progress.kv', 'sound.kv']);

  const later = { ...campaign, best: 950 };
  assert.deepEqual(await a.files.commit(job(2, later)), ok(2));
  await sync(a.dir, b.dir);
  const resumed = steamFiles(b.dir);
  const rows = await resumed.load();
  assert.deepEqual(
    rows.find((row) => row.key === key),
    job(70, later, effectsOff),
  );
  const mirror = new ProfileMirror(resumed, rows, diskAccess(false));
  const finished = { ...later, run: null };
  assert.equal(mirror.set(key, job(71, finished, effectsOff).text), 'ok');
  assert.equal(await mirror.drain(), true);
  assert.deepEqual(await disk(b.dir), {
    format: 1,
    revision: 71,
    text: encode(finished),
  });
  await sync(b.dir, a.dir);
  assert.deepEqual(
    await loaded(steamFiles(a.dir)),
    job(71, finished, musicOff),
  );
  assert.deepEqual(
    (await loaded(resumed)).text,
    job(71, finished, effectsOff).text,
  );
});

void test('A first title mute survives a missing campaign without replacing a local legacy run', async (t) => {
  const { dir, files } = await machine(t);
  const initial = { best: 0, run: null };
  assert.deepEqual(await files.commit(job(5, initial, musicOff)), ok(5));
  assert.equal((await disk(dir)).text, encode(initial));
  await rm(join(dir, 'progress.kv'));
  const reopened = steamFiles(dir);
  assert.deepEqual(await loaded(reopened), job(5, {}, musicOff));
  assert.deepEqual(await readdir(dir), ['sound.kv']);
  const raw = JSON.stringify({ best: 41 });
  await writeFile(join(dir, 'legacy.kv'), raw);
  assert.equal(
    (await reopened.commit(job(6, initial, enabled))).status,
    'blocked',
  );
  const rows = await reopened.load();
  assert.equal(rows.find((row) => row.key === key).text, null);
  assert.deepEqual(JSON.parse(rows.find((row) => row.key === legacy).text), {
    best: 41,
    ...musicOff,
  });
  assert.equal(await bytes(dir, 'legacy.kv'), raw);
});

void test('An old campaign stays migratable without importing foreign audio or changing offline storage', async (t) => {
  const { dir, files } = await machine(t);
  const old = {
    key,
    revision: 6,
    text: encode({ ...campaign, ...musicOff }, 19),
  };
  const offline = localFiles(dir);
  assert.deepEqual(await offline.commit(old), ok(6));
  assert.deepEqual(await loaded(offline), old);
  assert.deepEqual(await loaded(files), {
    ...old,
    text: encode({ ...campaign, ...enabled }, 19),
  });
  assert.equal((await files.commit({ ...old, revision: 7 })).status, 'blocked');
  assert.deepEqual(await files.commit(job(7, campaign, enabled)), ok(7));
  assert.equal((await disk(dir)).text, encode(campaign));
  assert.equal((await disk(dir, 'progress.kv.previous')).text, old.text);
});

void test('Stale revisions and a replaced campaign block even a device-only edit before touching local audio', async (t) => {
  const { dir, files } = await machine(t);
  const saved = job(6, campaign, musicOff);
  assert.deepEqual(await files.commit(saved), ok(6));
  const previous = await bytes(dir, 'sound.kv');
  const changed = job(7, campaign, effectsOff);
  for (const bad of [
    { ...changed, revision: 5 },
    { ...changed, revision: 6 },
    { ...changed, text: null },
    { ...changed, text: encode({ ...campaign, ...effectsOff }, 19) },
    { ...changed, text: encode({ ...campaign, ...effectsOff }, 21) },
    { ...changed, text: encode({ music: 'off' }) },
  ])
    assert.equal((await files.commit(bad)).status, 'blocked');
  assert.deepEqual(await files.commit(saved), ok(6));
  const other = await machine(t);
  assert.deepEqual(await other.files.commit(job(6, { best: 5000 })), ok(6));
  await sync(other.dir, dir);
  assert.equal((await files.commit(saved)).status, 'blocked');
  assert.equal((await files.commit(changed)).status, 'blocked');
  assert.equal(
    (await files.commit(job(8, { best: 800 }, effectsOff))).status,
    'blocked',
  );
  assert.equal(await bytes(dir), await bytes(other.dir));
  assert.equal(await bytes(dir, 'sound.kv'), previous);
});

void test('A failed checkpoint cannot alter sound and an interrupted second write retries the same durable revision', async (t) => {
  const { dir, files } = await machine(t);
  assert.deepEqual(await files.commit(job(1, campaign, musicOff)), ok(1));
  const baseline = await bytes(dir, 'sound.kv');
  const gameLock = join(dir, 'progress.kv.previous');
  const mixerLock = join(dir, 'sound.kv.previous');
  const next = job(2, { best: 1010 }, effectsOff);
  const mirror = new ProfileMirror(
    files,
    await files.load(),
    diskAccess(false),
  );
  await mkdir(gameLock);
  assert.equal(mirror.set(key, next.text), 'ok');
  assert.equal(await mirror.drain(), false);
  assert.equal((await disk(dir)).revision, 1);
  assert.equal(await bytes(dir, 'sound.kv'), baseline);
  await rm(gameLock, { recursive: true });
  await mkdir(mixerLock);
  assert.equal(await mirror.drain(), false);
  assert.equal(mirror.status(), 'blocked');
  const checkpoint = await bytes(dir);
  assert.equal(JSON.parse(checkpoint).revision, 2);
  assert.equal(await bytes(dir, 'sound.kv'), baseline);
  assert.equal((await files.commit(job(2, {}, enabled))).status, 'blocked');
  await rm(mixerLock, { recursive: true });
  assert.equal(await mirror.drain(), true);
  assert.equal(mirror.status(), 'saved');
  assert.equal(await bytes(dir), checkpoint);
  assert.equal((await disk(dir, 'progress.kv.previous')).revision, 1);
  assert.deepEqual(await loaded(steamFiles(dir)), next);
});

void test('Future or unreadable campaign data survives rejected writes and a good reload restores the writer', async (t) => {
  const { dir, files } = await machine(t);
  const path = join(dir, 'progress.kv');
  const change = job(10, campaign, musicOff);
  for (const text of ['{', encode({}, 21), encode([]), encode({ music: 0 })]) {
    const raw = JSON.stringify({ format: 1, revision: 2, text });
    await writeFile(path, raw);
    assert.deepEqual(await loaded(files), {
      key,
      text,
      revision: 2,
      blocked: true,
    });
    assert.equal((await files.commit(change)).status, 'blocked');
    assert.equal(await bytes(dir), raw);
  }
  await writeFile(path, '{');
  await assert.rejects(files.load());
  assert.equal((await files.commit(change)).status, 'blocked');
  assert.deepEqual(await readdir(dir), ['progress.kv']);
  await rm(path);
  await files.load();
  assert.deepEqual(await files.commit(change), ok(10));
});

void test('Replaced or unsupported local audio survives a campaign edit and cannot be silently reset', async (t) => {
  const { dir, files } = await machine(t);
  const raw = JSON.stringify({
    format: 1,
    revision: 3,
    text: encode(musicOff, 2),
  });
  await writeFile(join(dir, 'sound.kv'), raw);
  assert.equal(
    (await files.commit(job(5, campaign, enabled))).status,
    'blocked',
  );
  await files.load();
  assert.deepEqual(await files.commit(job(6, campaign, enabled)), ok(6));
  assert.equal(
    (await files.commit(job(7, campaign, effectsOff))).status,
    'blocked',
  );
  assert.equal(await bytes(dir, 'sound.kv'), raw);
  assert.equal((await disk(dir)).text, encode(campaign));
});

void test('Closing accepts the queued checkpoint and last mixer revision then refuses late renderer jobs', async (t) => {
  const { dir, files } = await machine(t);
  const first = files.commit(job(1, campaign, enabled));
  const second = files.commit(job(2, campaign, musicOff));
  const closed = files.close();
  assert.equal(
    (await files.commit(job(3, campaign, effectsOff))).status,
    'blocked',
  );
  await closed;
  assert.deepEqual(await first, ok(1));
  assert.deepEqual(await second, ok(2));
  assert.deepEqual(await loaded(steamFiles(dir)), job(2, campaign, musicOff));
  assert.equal((await disk(dir)).revision, 1);
});
