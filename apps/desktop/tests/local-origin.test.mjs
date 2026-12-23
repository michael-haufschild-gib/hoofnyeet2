import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir, link, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { playerReply, sourceOrigin, trustedFrame } from '../main/origin.mjs';

const sample = [
  {
    path: '/index.html',
    url: '/index.html',
    type: 'text/html',
    body: '<title>Fury</title>',
  },
  {
    path: '/assets/game-12345678.js',
    url: '/assets/game-12345678.js',
    type: 'text/javascript',
    body: 'void 0;',
  },
  {
    path: '/audio/menu.mp3',
    url: '/audio/menu.mp3?v=84d89877f0d4',
    type: 'audio/mpeg',
    body: '0123456789',
  },
  {
    path: '/assets/Rapier-12345678.wasm',
    url: '/assets/Rapier-12345678.wasm',
    type: 'application/wasm',
    body: 'bytes',
  },
].map((x) => ({
  ...x,
  bytes: Buffer.byteLength(x.body),
  digest: createHash('sha256').update(x.body).digest('hex'),
}));
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fury-local-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'audio'));
  await mkdir(join(dir, 'assets'));
  for (const x of sample) await writeFile(join(dir, x.path), x.body);
  const reply = playerReply(dir, sample);
  return Object.assign(
    (path, options) => reply(new Request(sourceOrigin + path, options)),
    { dir, reply },
  );
}
void test('Local renderer resolves the entry, lazy module, versioned music and WASM by exact identity', async (t) => {
  const get = await fixture(t);
  for (const record of sample) {
    const response = await get(record.url);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), record.type);
    assert.equal(await response.text(), record.body);
  }
  const page = await get('/');
  const csp = page.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self' 'wasm-unsafe-eval'/);
  assert.doesNotMatch(csp, /'unsafe-eval'/);
  assert.equal(await page.text(), sample[0].body);
});
void test('A player opened under a case variant of its parent still requires exact URL case', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'fury-install-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  // On case-sensitive volumes the second spelling creates a separate install.
  await mkdir(join(home, 'Café QA'));
  const root = join(home, 'Café qa', 'player');
  await mkdir(root, { recursive: true });
  await writeFile(join(root, 'index.html'), sample[0].body);
  const reply = playerReply(root, [sample[0]]);
  const page = await reply(new Request(sourceOrigin + '/'));
  assert.equal(page.status, 200);
  assert.equal(await page.text(), sample[0].body);
  const other = await reply(new Request(sourceOrigin + '/INDEX.HTML'));
  assert.equal(other.status, 404);
});
void test('Local renderer refuses stale queries, other origins, credentials and extra methods', async (t) => {
  const get = await fixture(t);
  for (const url of [
    '/audio/menu.mp3',
    '/audio/menu.mp3?v=stale',
    '/../profile.kv',
    '/assets/%2e%2e/profile.kv',
    '/audio%2fmenu.mp3?v=a19b',
    '/index.html?url=https://example.org',
  ]) {
    assert.equal((await get(url)).status, 404);
  }
  assert.equal((await get('/', { method: 'POST' })).status, 405);
  const reject = get.reply;
  for (const url of [
    'https://game/',
    'fury://other/',
    sourceOrigin + ':999/',
    sourceOrigin.replace('://', '://a@') + '/',
  ]) {
    assert.equal((await reject({ method: 'GET', url })).status, 404);
  }
});
void test('A media range preserves exact bytes, length and seek boundary including suffixes', async (t) => {
  const get = await fixture(t);
  const music = sample[2].url;
  for (const [range, content, body] of [
    ['bytes=2-4', 'bytes 2-4/10', '234'],
    ['bytes=8-', 'bytes 8-9/10', '89'],
    ['bytes=-2', 'bytes 8-9/10', '89'],
    ['bytes=0-100', 'bytes 0-9/10', '0123456789'],
  ]) {
    const response = await get(music, { headers: { Range: range } });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('Content-Range'), content);
    assert.equal(await response.text(), body);
  }
  const head = await get(music, { method: 'HEAD' });
  assert.equal(head.headers.get('Content-Length'), '10');
  assert.equal(await head.text(), '');
  for (const range of ['bytes=10-', 'bytes=-0', 'bytes=3-0', 'bytes=1-2,4-5']) {
    const response = await get(music, { headers: { Range: range } });
    assert.equal(response.status, 416);
    assert.equal(response.headers.get('Content-Range'), 'bytes */10');
  }
});
void test('Profile requests require the one installed player frame even when a child knows its URL', () => {
  const mainFrame = { url: sourceOrigin + '/' },
    sender = { mainFrame };
  const valid = { sender, senderFrame: mainFrame };
  assert.equal(trustedFrame(valid, sender), true);
  assert.equal(
    trustedFrame({ ...valid, senderFrame: { ...mainFrame } }, sender),
    false,
  );
  assert.equal(trustedFrame({ ...valid, sender: {} }, sender), false);
  mainFrame.url = 'https://example.org/';
  assert.equal(trustedFrame(valid, sender), false);
});
void test('A retry resolves one inventoried JavaScript module with a positive uint32 and no other query', async (t) => {
  const get = await fixture(t);
  const chunk = sample[1];
  for (const id of [1, 7, 100, 0xffff_ffff]) {
    const url = chunk.url + '?retry=' + id;
    const response = await get(url);
    assert.equal(response.status, 200, url);
    assert.equal(response.headers.get('content-type'), chunk.type);
    assert.equal(await response.text(), chunk.body);
    const head = await get(url, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), String(chunk.body.length));
    assert.equal(await head.text(), '');
  }
  for (const tail of [
    '',
    '0',
    '01',
    '-1',
    '+1',
    '0.1',
    '1e3',
    '0x1',
    '4294967296',
    '999999999999',
    '1&retry=2',
    '1&v=2',
    '1?',
    '%31',
  ]) {
    const path = chunk.url + '?retry=' + tail;
    assert.equal((await get(path)).status, 404, path);
  }
  for (const path of [
    '/index.html',
    '/audio/menu.mp3',
    '/audio/menu.mp3?v=84d89877f0d4',
    sample[3].url,
    '/assets/absent-12345678.js',
    '/assets/%67ame-12345678.js',
    '/assets/game-12345678.js?v=1',
  ]) {
    assert.equal((await get(path + '?retry=1')).status, 404, path);
  }
  const records = [
    '/entry.js',
    '/assets/unhashed.js',
    '/assets/head-123456789.js',
    '/assets/sub/head-12345678.js',
  ].map((path) => ({ ...chunk, path, url: path }));
  for (const record of records)
    assert.throws(() => playerReply(get.dir, [...sample, record]), /packaged/i);
  const handler = get.reply;
  for (const url of [
    ...records.map(({ url }) => sourceOrigin + url),
    'fury://other' + chunk.url,
    'https://game' + chunk.url,
    sourceOrigin + ':77' + chunk.url,
    sourceOrigin.replace('://', '://id@') + chunk.url,
  ]) {
    assert.equal(
      (
        await handler({
          url: url + '?retry=1',
          method: 'HEAD',
          headers: new Headers(),
        })
      ).status,
      404,
      url,
    );
  }
  assert.equal(
    (await get(chunk.url + '?retry=1', { method: 'POST' })).status,
    405,
  );
});

void test('The packaged protocol rejects ambiguous, unversioned and out-of-root manifest rows before serving anything', async (t) => {
  const { dir } = await fixture(t);
  const music = sample[2];
  const unsafe = [
    { url: '/audio/menu.mp3' },
    { url: music.url + '&v=2' },
    { url: music.url.replace('84d', '84e') },
    { path: '/audio/../progress.kv' },
    { path: '/audio/ap.par/../menu.mp3' },
    { path: '//game/audio/menu.mp3' },
    { type: 'text/javascript' },
    { bytes: -1 },
    { digest: 'bad' },
    { bytes: 1.5 },
  ];
  for (const delta of unsafe) {
    assert.throws(
      () => playerReply(dir, [...sample.slice(0, 2), { ...music, ...delta }]),
      /packaged/i,
    );
  }
  assert.throws(() => playerReply(dir, [...sample, sample[0]]), /packaged/i);
  assert.throws(() => playerReply(dir, sample.slice(1)), /packaged/i);
});
void test('A missing package file, symlinked directory or changed bytes never disclose a local file', async (t) => {
  const get = await fixture(t);
  const audio = join(get.dir, 'audio');
  const target = join(audio, 'menu.mp3');
  const music = sample[2].url;
  await writeFile(target, '9876543210');
  assert.equal((await get(music)).status, 500);
  await rm(target);
  assert.equal((await get(music, { method: 'HEAD' })).status, 500);
  const foreign = await mkdtemp(join(tmpdir(), 'fury-external-'));
  t.after(() => rm(foreign, { recursive: true, force: true }));
  const outside = join(foreign, 'menu.mp3');
  await writeFile(outside, sample[2].body);
  await link(outside, target);
  assert.equal((await get(music)).status, 500);
  await rm(audio, { recursive: true });
  await symlink(foreign, audio, 'junction');
  assert.equal((await get(music)).status, 500);
});
