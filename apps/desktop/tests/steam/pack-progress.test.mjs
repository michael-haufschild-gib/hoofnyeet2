import assert from 'node:assert/strict';
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { stagePacks } from '../../../../tooling/desktop/steam/packs.mjs';
import { desktopPacks } from '../../main/packs.mjs';

const empty = { completed: [], art: null, music: null };
const base = { id: 'base' };
const first = { completed: ['one:stage'], art: 'one:coat', music: 'one:song' };
const saved = { status: 'ok', revision: 1 };

async function stageFixture(root, id, appId) {
  const files = [];
  const text = {};
  for (const name of ['title', 'stage', 'coat', 'song'])
    text[id + ':' + name] = name;
  const webp = Buffer.from(
    '5249464612000000574542505650384c050000002f0000000000',
    'hex',
  );
  const mp3 = Buffer.concat([
    Buffer.from([0xff, 0xfb, 0x90, 0x64]),
    Buffer.alloc(413),
  ]);
  for (const [path, bytes] of [
    ['levels/stage.json', JSON.stringify({ id: id + ':stage', order: 1 })],
    ['art/coat.webp', webp],
    ['audio/song.mp3', mp3],
    ['strings/en.json', JSON.stringify({ id: id + ':en', text })],
  ]) {
    await mkdir(join(root, id, path.split('/')[0]), { recursive: true });
    await writeFile(join(root, id, path), bytes);
    files.push(path);
  }
  const manifest = {
    format: 1,
    id,
    appId,
    version: 2,
    delivery: 'depot',
    minGameVersion: '1.0.0',
    files,
  };
  await writeFile(join(root, id, 'pack.json'), JSON.stringify(manifest));
}

async function twoPacks(t) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'fury-depot-')));
  t.after(() => rm(home, { recursive: true, force: true }));
  const root = join(home, 'resources');
  const profile = join(home, 'profile');
  await mkdir(profile);
  await stageFixture(root, 'one', 0xffff_fffe);
  await stageFixture(root, 'two', 0xffff_fffd);
  const baseAppId = 0xffff_ffff;
  const { catalog } = await stagePacks(root, '1.0.0', baseAppId);
  const user = { id: '9007199254740992', owned: true, installed: true };
  const options = {
    profile,
    root,
    depotRoot: root,
    baseAppId,
    catalog,
    gameVersion: '1.0.0',
    account: () => user.id,
    apps: {
      isSubscribedApp: (id) => id === catalog[1].appId || user.owned,
      isDlcInstalled: (id) => id === catalog[1].appId || user.installed,
    },
  };
  const packs = desktopPacks(options);
  t.after(() => packs.progress.close());
  const path = join(profile, '.packs', 'one', 'progress.kv');
  return { options, user, path, packs, progress: packs.progress };
}

async function complete(progress) {
  assert.deepEqual(await progress.read('one'), {
    id: 'one',
    revision: 0,
    version: 1,
    data: empty,
  });
  assert.deepEqual(await progress.save('one', 0, first), saved);
}

void test('A staged MP3 serves its pinned audio range only while the pack is owned', async (t) => {
  const { packs, user } = await twoPacks(t);
  const url = 'fury://game/packs/one/audio/song.mp3';
  const { assets } = await packs.select('one');
  assert.deepEqual(
    assets.find((asset) => asset.id === first.music),
    {
      id: first.music,
      label: 'song',
      type: 'audio',
      url,
    },
  );
  const request = new Request(url, { headers: { Range: 'bytes=0-3' } });
  const response = await packs.reply(request);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  assert.equal(response.headers.get('content-range'), 'bytes 0-3/417');
  assert.deepEqual(
    [...new Uint8Array(await response.arrayBuffer())],
    [0xff, 0xfb, 0x90, 0x64],
  );
  user.owned = false;
  assert.equal((await packs.reply(request)).status, 404);
});

void test('Revocation, uninstallation and a partial reinstall use base assets and restore the same progress', async (t) => {
  const { progress, user, options, packs, path } = await twoPacks(t);
  await complete(progress);
  const original = await readFile(path);
  user.owned = false;
  assert.equal((await progress.save('one', 1, first)).status, 'blocked');
  assert.deepEqual(await progress.read('one'), base);
  user.owned = true;
  user.installed = false;
  assert.deepEqual(await progress.read('one'), base);
  user.installed = true;
  const audio = join(options.root, 'one/audio/song.mp3');
  await rename(audio, audio + '.part');
  packs.invalidate();
  assert.deepEqual(await progress.read('one'), base);
  await rename(audio + '.part', audio);
  assert.deepEqual(await progress.read('one'), {
    id: 'one',
    revision: 1,
    version: 1,
    data: first,
  });
  assert.deepEqual(await readFile(path), original);
});

void test('A second pack cannot read or save another namespace even if its profile path is redirected', async (t) => {
  const { progress, options, path, user } = await twoPacks(t);
  await complete(progress);
  const original = await readFile(path);
  assert.deepEqual(await progress.read('../one'), base);
  assert.deepEqual(await progress.read('base'), base);
  assert.deepEqual((await progress.read('two')).data, empty);
  assert.equal((await progress.save('two', 0, first)).status, 'blocked');
  const two = { ...empty, completed: ['two:stage'] };
  assert.deepEqual(await progress.save('two', 0, two), saved);
  user.owned = false;
  assert.deepEqual((await progress.read('two')).data, two);
  const folder = join(options.profile, '.packs');
  await rename(join(folder, 'two'), join(folder, 'old'));
  await symlink(join(folder, 'one'), join(folder, 'two'), 'junction');
  assert.equal((await progress.save('two', 1, two)).status, 'blocked');
  assert.deepEqual(await progress.read('two'), base);
  assert.deepEqual(await readFile(path), original);
});

void test('Newer schemas, later content, malformed data and foreign accounts remain read-only', async (t) => {
  const { path, progress } = await twoPacks(t);
  await complete(progress);
  const envelope = JSON.parse(await readFile(path, 'utf8'));
  const value = JSON.parse(envelope.text);
  for (const text of [
    '{',
    JSON.stringify({ ...value, version: 2 }),
    JSON.stringify({ ...value, data: { ...value.data, release: 3 } }),
    JSON.stringify({ ...value, data: { ...value.data, owner: '123' } }),
    JSON.stringify({ ...value, data: { ...value.data, id: 'two' } }),
    JSON.stringify({ ...value, data: { ...value.data, progress: null } }),
  ]) {
    const raw = JSON.stringify({ ...envelope, text });
    await writeFile(path, raw);
    assert.deepEqual(await progress.read('one'), base);
    assert.equal((await progress.save('one', 1, first)).status, 'blocked');
    assert.equal(await readFile(path, 'utf8'), raw);
  }
});

void test('An external restore at the same revision blocks a pending pack save', async (t) => {
  const { path, progress } = await twoPacks(t);
  await complete(progress);
  const replacement = (await readFile(path, 'utf8')).replace(
    'one:coat',
    'one:other',
  );
  await writeFile(path, replacement);
  assert.equal((await progress.save('one', 1, first)).status, 'blocked');
  assert.equal(await readFile(path, 'utf8'), replacement);
});

void test('An interrupted pack replacement retains its acknowledged record and ignores abandoned writes', async (t) => {
  const { path, progress, options } = await twoPacks(t);
  await complete(progress);
  const original = await readFile(path);
  await writeFile(path + '.partial.next', 'unfinished');
  await mkdir(path + '.previous');
  const change = { ...first, art: null };
  assert.equal((await progress.save('one', 1, change)).status, 'blocked');
  await progress.close();
  assert.deepEqual(await readFile(path), original);
  const next = desktopPacks(options).progress;
  assert.deepEqual((await next.read('one')).data, first);
  await next.close();
});

void test('An account change denies pending reads, queued writes and another user’s copied save', async (t) => {
  const { path, progress, options, packs, user } = await twoPacks(t);
  await complete(progress);
  const original = await readFile(path);
  const pending = progress.save('one', 1, first);
  packs.invalidate();
  assert.equal((await pending).status, 'blocked');
  const reading = progress.read('one');
  user.id = '9007199254740993';
  assert.deepEqual(await reading, base);
  const next = desktopPacks(options).progress;
  assert.deepEqual(await next.read('one'), base);
  assert.equal((await next.save('one', 1, first)).status, 'blocked');
  await next.close();
  assert.deepEqual(await readFile(path), original);
});

void test('Only one matching revision commits and closing drains it without losing completed levels', async (t) => {
  const { path, progress } = await twoPacks(t);
  await complete(progress);
  assert.equal((await progress.save('one', 1, empty)).status, 'blocked');
  const change = { ...first, music: null };
  const pending = progress.save('one', 1, change);
  const duplicate = progress.save('one', 1, first);
  const done = progress.close();
  assert.deepEqual(await pending, { status: 'ok', revision: 2 });
  assert.equal((await duplicate).status, 'blocked');
  await done;
  assert.equal((await progress.save('one', 2, first)).status, 'blocked');
  assert.equal(JSON.parse(await readFile(path, 'utf8')).revision, 2);
  assert.equal(
    JSON.parse(await readFile(path + '.previous', 'utf8')).revision,
    1,
  );
});

void test('An observed refund invalidates only that pack’s open revision until rehydrated', async (t) => {
  const { progress, user, packs, path } = await twoPacks(t);
  await complete(progress);
  assert.deepEqual((await progress.read('two')).data, empty);
  const before = await readFile(path);
  user.owned = false;
  assert.deepEqual(
    (await packs.refresh()).map((row) => row.state),
    ['locked', 'ready'],
  );
  user.owned = true;
  assert.deepEqual(
    (await packs.refresh()).map((row) => row.state),
    ['ready', 'ready'],
  );
  assert.equal((await progress.save('one', 1, first)).status, 'blocked');
  assert.deepEqual(await readFile(path), before);
  assert.deepEqual(await progress.save('two', 0, empty), saved);
  assert.deepEqual((await progress.read('one')).data, first);
  await packs.refresh();
  assert.deepEqual(await progress.save('one', 1, first), {
    status: 'ok',
    revision: 2,
  });
});

void test('A restored pack slot follows the same owner into another profile and survives a lost family grant', async (t) => {
  const { progress, user, options, path } = await twoPacks(t);
  await complete(progress);
  const copy = await readFile(path);
  const profile = join(options.profile, '..', 'restored');
  const folder = join(profile, '.packs', 'one');
  await mkdir(folder, { recursive: true });
  const target = join(folder, 'progress.kv');
  await writeFile(target, copy);
  const restored = desktopPacks({ ...options, profile });
  user.owned = false;
  assert.deepEqual(await restored.progress.read('one'), base);
  assert.deepEqual(await restored.select('one'), base);
  user.owned = true;
  assert.deepEqual((await restored.progress.read('one')).data, first);
  assert.equal((await restored.select('one')).assets.length, 3);
  await restored.progress.close();
  user.id = '9007199254740993';
  const foreign = desktopPacks({ ...options, profile }).progress;
  assert.deepEqual(await foreign.read('one'), base);
  assert.equal((await foreign.save('one', 1, first)).status, 'blocked');
  await foreign.close();
  assert.deepEqual(await readFile(target), copy);
});
