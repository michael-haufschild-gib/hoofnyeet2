import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { archiveMembers } from '../../desktop/archive.mjs';
import { digest } from '../../portable/identity.mjs';
import { deliverPlayer, verifyPlayer } from '../delivery.mjs';
import { playerBuild } from '../player.mjs';
import { playablesBundle } from '../playables.mjs';
import { portalFrame, portalResponse } from '../playables/portal.mjs';

const sdk = '<script src="https://www.youtube.com/game_api/v1"></script>';
const moduleTag =
  '<script type="module" crossorigin src="./assets/player-abcd1234.js"></script>';
const html =
  '<!doctype html><html><head>' +
  sdk +
  moduleTag +
  '</head><body><div id="saddling" role="status"></div></body></html>';
const root = join(import.meta.dirname, '../../..');

void test('the local Playables iframe restricts only the entry response and keeps the SDK exception separate from network access', () => {
  const entry = 'https://game.invalid/channel/build-1/index.html';
  const file = { body: Buffer.from(html), contentType: 'text/html' };
  const document = portalResponse(entry, entry, file);
  const policy = document.headers['Content-Security-Policy'].split('; ');
  const sandbox = 'allow-pointer-lock allow-same-origin allow-scripts';
  assert.ok(portalFrame(entry).includes('sandbox="' + sandbox + '"'));
  assert.ok(policy.includes('sandbox ' + sandbox));
  assert.ok(policy.includes("default-src 'none'"));
  assert.ok(policy.includes("connect-src 'self' blob: data:"));
  assert.ok(policy.includes("worker-src 'self' blob:"));
  const scripts = policy.find((line) => line.startsWith('script-src '));
  assert.match(scripts, / https:\/\/www\.youtube\.com\/game_api\/v1 /);
  assert.doesNotMatch(scripts, /data:|\*/);
  assert.equal(document.body, file.body);
  assert.equal(portalResponse(entry, entry + '.js', file), file);
  assert.equal(file.headers, undefined);
});

function sample(page = html) {
  const entries = [
    ['/assets/player-abcd1234.js', 'text/javascript', 'console.log(1);'],
    ['/assets/physics-abcd1234.wasm', 'application/wasm', 'WASM'],
    ['/index.html', 'text/html', page],
  ];
  const files = new Map();
  const records = entries.map(([path, type, source]) => {
    const bytes = Buffer.from(source);
    files.set('app/player' + path, bytes);
    return {
      path,
      url: path,
      type,
      bytes: bytes.length,
      digest: digest(bytes),
    };
  });
  return { files, records };
}

void test('the YouTube build supplies the blocking SDK ahead of an immediate loading screen and its own relative entry', () => {
  for (const args of [['--target=youtube'], ['--target', 'youtube']]) {
    const config = playerBuild(args);
    assert.equal(config.root, root);
    assert.equal(config.envFile, false);
    assert.equal(config.base, './');
    assert.deepEqual(config.build, {
      outDir: join(root, 'output/youtube/app/player'),
      write: false,
      copyPublicDir: false,
    });
    const transform = config.plugins[0].transformIndexHtml;
    assert.equal(transform.order, 'pre');
    const page = transform.handler(
      readFileSync(join(root, 'index.html'), 'utf8'),
    );
    assert.equal(page.split(sdk).length, 2);
    assert.equal(page.indexOf('<script'), page.indexOf(sdk));
    assert.match(page, /<div id="saddling" role="status">/);
    assert.match(page, /Loading the brawl/);
    assert.doesNotMatch(page, /boot-start|Play free|Reload game/);
    assert.match(page, /src="\/apps\/web\/src\/playables\/main\.tsx"/);
  }
  for (const arg of ['--mode=e2e', '--outDir', '--target=web']) {
    assert.throws(
      () => playerBuild(['--target=youtube', arg]),
      /build:player --target/,
    );
  }
});

void test('the Playables shell accepts the startup modules used for WebKit recovery when they all resolve locally', async () => {
  const extra = '/assets/extra-Qo7fUjmU.js';
  const more = moduleTag.replace('./assets/player-abcd1234.js', '.' + extra);
  const { files, records } = sample(html.replace(moduleTag, moduleTag + more));
  const data = Buffer.from('void 0;');
  files.set('app/player' + extra, data);
  records.unshift({
    path: extra,
    url: extra,
    type: 'text/javascript',
    bytes: data.length,
    digest: digest(data),
  });
  const result = await playablesBundle(files, records);
  assert.equal(result.manifest.files, 4);
});

void test('the portal ZIP reproduces root files in order and protects an altered local archive on delivery', async (t) => {
  const { files, records } = sample();
  const first = await playablesBundle(files, records);
  const second = await playablesBundle(files, records);
  assert.deepEqual(first, second);
  const { archive, manifest } = first;
  const key = 'app/hoof-and-yeet.zip';
  assert.deepEqual([...archive.keys()], [key]);
  assert.deepEqual(
    archiveMembers(archive.get(key)).map((m) => m.name),
    records.map((r) => r.path.slice(1)),
  );
  assert.equal(manifest.files, 3);
  assert.equal(manifest.digest, digest(archive.get(key)));
  const out = mkdtempSync(join(tmpdir(), 'fury-youtube-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const stamp = { target: 'youtube', playables: manifest };
  deliverPlayer(out, stamp, archive);
  verifyPlayer(out, stamp, second.archive);
  writeFileSync(join(out, 'youtube', key), 'owner change');
  assert.throws(
    () => deliverPlayer(out, stamp, archive),
    /files or receipt changed/,
  );
  assert.equal(readFileSync(join(out, 'youtube', key), 'utf8'), 'owner change');
  assert.throws(
    () => deliverPlayer(out, stamp, files),
    /only the playable ZIP/,
  );
});

void test('the Playables shell rejects an early module, absolute origins, missing scripts and visible packaging residue', async () => {
  for (const broken of [
    html.replace(sdk, ''),
    html.replace(sdk + moduleTag, moduleTag + sdk),
    html.replace('./assets', '/assets'),
    html.replace('./assets', 'https://outside.example/assets'),
    html.replace('player-', 'missing-'),
    html.replace('saddling', 'boot-start'),
    html.replace(sdk, sdk + '<script src="./extra.js"></script>'),
    html.replace(sdk, sdk + '<script>untrusted()</script>'),
    html.replace(moduleTag, moduleTag + moduleTag),
  ]) {
    const { files, records } = sample(broken);
    await assert.rejects(
      playablesBundle(files, records),
      /SDK|relative|script|Unknown HTML|assets|saddling|execute/,
    );
  }
});

void test('the YouTube envelope rejects unsafe names, oversized files and a stale digest before a local delivery', async () => {
  for (const [patch, pattern] of [
    [{ path: '/../player.js' }, /filename/],
    [{ path: '/bad name.js' }, /filename/],
    [{ path: '/INDEX.HTML' }, /Ambiguous Playables path/],
    [{ bytes: 30 * 1024 * 1024 }, /30 MiB file/],
    [{ digest: 'wrong' }, /Altered member/],
  ]) {
    const { files, records } = sample();
    Object.assign(records[0], patch);
    await assert.rejects(playablesBundle(files, records), pattern);
  }
});
