import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  link,
  mkdir,
  mkdtemp,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { localFiles } from '../../main/files.mjs';
import { desktopPacks } from '../../main/packs.mjs';

const url = 'fury://game/packs/trial/levels/open.json';
const level = '{"id":"trial:open","order":1}';
const words = JSON.stringify({
  id: 'trial:en',
  text: { 'trial:title': 'Test', 'trial:open': 'Opening' },
});

function file(path, data) {
  return {
    path,
    bytes: Buffer.byteLength(data),
    digest: createHash('sha256').update(data).digest('hex'),
  };
}

function trusted(request) {
  const { files, format, id, version, appId, delivery, minGameVersion } =
    request;
  const header = { format, id, version, appId, delivery, minGameVersion };
  const raw = JSON.stringify({
    ...header,
    files: files.map((entry) => entry.path),
  });
  const { bytes, digest } = file('pack.json', raw);
  return { raw, row: { ...request, manifest: { bytes, digest } } };
}

const { raw, row: trial } = trusted({
  format: 1,
  id: 'trial',
  version: 2,
  appId: 0xffff_fffe,
  delivery: 'depot',
  minGameVersion: '1.10.0',
  files: [file('levels/open.json', level), file('strings/en.json', words)],
});
const states = (state) => [{ id: 'trial', version: 2, state }];
const read = (packs, path = url, method = 'GET') =>
  packs.reply({ method, url: path, headers: new Headers() });

async function fixture(t) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'fury-packs-')));
  t.after(() => rm(home, { recursive: true, force: true }));
  const root = join(home, 'packs');
  const dir = join(root, 'trial');
  await mkdir(join(dir, 'levels'), { recursive: true });
  await mkdir(join(dir, 'strings'));
  await writeFile(join(dir, 'pack.json'), raw);
  await writeFile(join(dir, 'levels/open.json'), level);
  await writeFile(join(dir, 'strings/en.json'), words);
  const user = { account: '9007199254740992', owned: true, installed: true };
  const checks = [];
  const options = {
    root,
    depotRoot: root,
    baseAppId: 0xffff_ffff,
    account: () => user.account,
    gameVersion: '1.10.0',
    catalog: [trial],
    apps: {
      isSubscribedApp(id) {
        checks.push(['owned', id]);
        return user.owned;
      },
      isDlcInstalled(id) {
        checks.push(['installed', id]);
        return user.installed;
      },
    },
  };
  return { home, dir, user, checks, options, packs: desktopPacks(options) };
}

void test('An empty desktop catalog needs neither a packs folder nor an account', async () => {
  let calls = 0;
  const packs = desktopPacks({ account: () => ++calls });
  assert.deepEqual(await packs.list(), []);
  assert.deepEqual(await packs.progress.read('trial'), { id: 'base' });
  assert.equal((await read(packs)).status, 404);
  assert.equal(calls, 0);
});

void test('An owned depot waits for installation while bundled data needs ownership alone', async (t) => {
  const { user, checks, packs, options, dir } = await fixture(t);
  user.owned = false;
  assert.deepEqual(await packs.list(), states('locked'));
  assert.deepEqual(checks, [['owned', trial.appId]]);
  assert.equal((await read(packs)).status, 404);
  user.owned = true;
  user.installed = false;
  assert.deepEqual(await packs.list(), states('waiting'));
  assert.deepEqual(checks.at(-1), ['installed', trial.appId]);
  assert.equal((await read(packs)).status, 404);
  const bundledData = trusted({ ...trial, delivery: 'bundled' });
  await writeFile(join(dir, 'pack.json'), bundledData.raw);
  const bundled = desktopPacks({
    ...options,
    catalog: [bundledData.row],
  });
  checks.length = 0;
  assert.deepEqual(await bundled.list(), states('ready'));
  assert.equal(
    checks.some(([key]) => key === 'installed'),
    false,
  );
  user.owned = false;
  assert.equal((await read(bundled)).status, 404);
  user.owned = true;
  user.installed = true;
  await writeFile(join(dir, 'pack.json'), raw);
  assert.deepEqual(await packs.refresh(), states('ready'));
});

void test('An unsupported game or unavailable Steam client never unlocks files on disk', async (t) => {
  const { user, options, packs } = await fixture(t);
  const old = desktopPacks({ ...options, gameVersion: '1.9.99' });
  assert.deepEqual(await old.list(), states('incompatible'));
  assert.equal((await read(old)).status, 404);
  user.installed = undefined;
  assert.deepEqual(await packs.list(), states('unavailable'));
  options.apps.isSubscribedApp = () => {
    throw new Error('Disconnected.');
  };
  assert.deepEqual(await packs.list(), states('unavailable'));
  assert.equal((await read(packs)).status, 404);
});

void test('Pack requests serve only declared local data with no script or cache permission', async (t) => {
  const { packs } = await fixture(t);
  const response = await read(packs);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/json');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(
    response.headers.get('content-security-policy'),
    /default-src 'none'/,
  );
  assert.equal(await response.text(), level);
  const head = await read(packs, url, 'HEAD');
  assert.equal(head.headers.get('content-length'), String(level.length));
  assert.equal(await head.text(), '');
  assert.equal((await read(packs, url, 'POST')).status, 405);
  for (const path of [
    url + '?v=stale',
    url.replace('game/', 'other/'),
    url.replace('open.json', '../strings/en.json'),
    url.replace('levels/', 'levels%2f'),
    url.replace('open.json', 'hidden.json'),
    url.replace('fury:', 'https:'),
  ])
    assert.equal((await read(packs, path)).status, 404, path);
});

void test('Catalog validation rejects code, path aliases and duplicate pack identities before use', async (t) => {
  const { options } = await fixture(t);
  for (const path of [
    'art/x.svg',
    'levels/x.js',
    'art/x.wasm',
    'audio/x.mp4',
    'audio/x.MP3',
    'audio/x.mp3.js',
    'levels/x.mp3',
    'levels/../open.json',
    'levels/nul.json',
  ]) {
    const catalog = [{ ...trial, files: [file(path, level)] }];
    assert.throws(
      () => desktopPacks({ ...options, catalog }),
      /Invalid pack file/,
    );
  }
  for (const row of [
    { format: 2 },
    { id: 'base' },
    { appId: options.baseAppId },
    { version: 0 },
    { minGameVersion: '1.2' },
    { id: '../trial' },
    { appId: 0 },
    { delivery: 'free' },
  ])
    assert.throws(
      () => desktopPacks({ ...options, catalog: [{ ...trial, ...row }] }),
      /Invalid pack/,
    );
  assert.throws(
    () => desktopPacks({ ...options, catalog: [trial, trial] }),
    /Duplicate pack/,
  );
});

void test('A correct digest cannot turn executable text or another namespace into pack data', async (t) => {
  const { options, dir } = await fixture(t);
  for (const [path, data] of [
    ['levels/open.json', '{"id":"other:open","order":1}'],
    ['levels/open.json', '{"id":"trial:open","order":1,"eval":"code"}'],
    ['levels/open.json', 'alert(1)'],
    ['art/open.webp', '<script></script>'],
    ['audio/open.mp3', 'void 0'],
  ]) {
    await mkdir(join(dir, path.split('/')[0]), { recursive: true });
    await writeFile(join(dir, path), data);
    const bad = trusted({
      ...trial,
      files: [file(path, data), trial.files[1]],
    });
    await writeFile(join(dir, 'pack.json'), bad.raw);
    const packs = desktopPacks({ ...options, catalog: [bad.row] });
    assert.deepEqual(await packs.list(), states('invalid'));
    const response = await read(packs, 'fury://game/packs/trial/' + path);
    assert.equal(response.status, 404);
  }
});

void test('A file change, hard link or redirected directory revokes a previously verified pack', async (t) => {
  const { dir, home, packs } = await fixture(t);
  const target = join(dir, 'levels/open.json');
  assert.deepEqual(await packs.list(), states('ready'));
  await writeFile(target, level.replace('1', '2'));
  assert.equal((await read(packs)).status, 404);
  await writeFile(target, level);
  await link(target, join(home, 'copy'));
  assert.deepEqual(await packs.list(), states('invalid'));
  await rm(join(home, 'copy'));
  assert.equal((await read(packs)).status, 200);
  const strings = join(dir, 'strings');
  const moved = join(home, 'moved');
  await rename(strings, moved);
  await symlink(moved, strings, 'junction');
  assert.equal((await read(packs)).status, 404);
});

void test('A pending reply cannot outlive its account, license or depot generation', async (t) => {
  const { user, packs, options } = await fixture(t);
  const prior = read(packs);
  packs.invalidate();
  assert.equal((await prior).status, 404);
  const refunded = read(packs);
  user.owned = false;
  assert.equal((await refunded).status, 404);
  user.owned = true;
  const pending = read(packs);
  user.account = '9007199254740993';
  assert.equal((await pending).status, 404);
  assert.deepEqual(await packs.list(), states('unavailable'));
  const next = desktopPacks(options);
  assert.equal((await read(next)).status, 200);
  user.account = null;
  assert.equal((await read(next)).status, 404);
});

void test('Removing and restoring an optional pack leaves the durable profile intact', async (t) => {
  const { home, dir, user, options } = await fixture(t);
  const folder = join(home, 'profile');
  await mkdir(folder);
  const packs = desktopPacks({ ...options, profile: folder });
  const profile = localFiles(folder);
  const job = {
    key: 'hoof-and-yeet:fury',
    revision: 1,
    text: JSON.stringify({ version: 1, data: { best: 7 } }),
  };
  await profile.load();
  assert.equal((await profile.commit(job)).status, 'ok');
  await profile.close();
  const extra = { completed: ['trial:open'], art: null, music: null };
  await packs.progress.read('trial');
  assert.equal((await packs.progress.save('trial', 0, extra)).status, 'ok');
  assert.equal((await read(packs)).status, 200);
  user.owned = false;
  await rename(dir, join(home, 'removed'));
  assert.deepEqual(await packs.list(), states('locked'));
  user.owned = true;
  assert.deepEqual(await packs.list(), states('waiting'));
  assert.deepEqual((await localFiles(folder).load())[0], job);
  await rename(join(home, 'removed'), dir);
  assert.deepEqual(await packs.list(), states('ready'));
  assert.deepEqual((await packs.progress.read('trial')).data, extra);
  await packs.progress.close();
  assert.deepEqual((await localFiles(folder).load())[0], job);
});

void test('Reading a depot in parts hashes the whole file and forbids app manifests', async (t) => {
  const { packs, dir } = await fixture(t);
  const part = (range) =>
    packs.reply({ method: 'GET', url, headers: new Headers({ range }) });
  const response = await part('bytes=1-4');
  assert.equal(response.status, 206);
  assert.equal(
    response.headers.get('content-range'),
    'bytes 1-4/' + level.length,
  );
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await response.text(), level.slice(1, 5));
  assert.equal((await part('bytes=49-50')).status, 416);
  assert.equal(
    (await read(packs, url.replace('levels/open.json', 'pack.json'))).status,
    404,
  );
  await writeFile(join(dir, 'levels/open.json'), level.replace('1', '7'));
  assert.equal((await part('bytes=1-4')).status, 404);
});

void test('A changed install manifest immediately selects base until a matching release returns', async (t) => {
  const { packs, dir, user } = await fixture(t);
  const base = { id: 'base' };
  const first = await packs.select('trial', 'en');
  assert.equal(first.title, 'Test');
  await writeFile(
    join(dir, 'pack.json'),
    raw.replace('"version":2', '"version":3'),
  );
  assert.deepEqual(await packs.refresh(), states('invalid'));
  assert.deepEqual(await packs.select('trial', 'en'), base);
  assert.equal((await read(packs)).status, 404);
  await writeFile(join(dir, 'pack.json'), raw);
  assert.deepEqual(await packs.refresh(), states('ready'));
  assert.deepEqual(await packs.select('trial', 'en'), first);
  user.owned = false;
  assert.deepEqual(await packs.refresh(), states('locked'));
  assert.deepEqual(await packs.select('trial', 'en'), base);
  user.owned = true;
  assert.deepEqual(await packs.select('trial', 'en'), first);
  user.installed = false;
  assert.deepEqual(await packs.select('trial', 'en'), base);
});

void test('A rights poll notices an uninstall and checks all files on reinstall before unlocking', async (t) => {
  const { packs, dir, user } = await fixture(t);
  assert.deepEqual(await packs.refresh(), states('ready'));
  assert.deepEqual(await packs.refresh('licenses'), states('ready'));
  user.installed = false;
  assert.deepEqual(await packs.refresh('licenses'), states('waiting'));
  const file = join(dir, 'strings/en.json');
  await writeFile(file, words.replace('Test', 'Gone'));
  user.installed = true;
  assert.deepEqual(await packs.refresh('licenses'), states('invalid'));
  assert.deepEqual(await packs.select('trial'), { id: 'base' });
  await writeFile(file, words);
  assert.deepEqual(await packs.refresh('licenses'), states('ready'));
  user.owned = false;
  assert.deepEqual(await packs.refresh('licenses'), states('locked'));
  assert.equal((await read(packs)).status, 404);
});
