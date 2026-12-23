import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { archiveMembers } from '../../desktop/archive.mjs';
import { inspectTree } from '../../desktop/tree.mjs';
import { digest } from '../../portable/identity.mjs';
import { compareText } from '../../portable/source.mjs';
import { verifyPlayer } from '../delivery.mjs';
import { installedPlayerInputs } from '../installed.mjs';
import { LAUNCHER_ART, desktopLauncherFiles } from '../launcher.mjs';
import { mobileHost } from '../mobile.mjs';
import { checkApplication, rendererFiles } from '../renderer.mjs';
import { webCandidate } from '../web-candidate.mjs';
import {
  reportedVersion,
  requireEvidence,
  reviewBytes,
  reviewFolder,
} from './evidence.mjs';

/** Reuse the route ID and exact public-media comparison. Code bytes are observed from dist. */
export function webInventory(root) {
  const dist = reviewFolder(root, 'dist');
  const assets = [];
  for (const [fileName, node] of inspectTree(dist)) {
    if (node.kind === 'dir') continue;
    assert.equal(node.kind, 'file');
    if (fileName === 'index.html' || fileName.startsWith('assets/'))
      assets.push({
        fileName,
        type: 'asset',
        source: reviewBytes(dist, fileName),
      });
  }
  const player = rendererFiles(reviewFolder(root, 'public'), assets, 'web');
  const { id } = webCandidate(dist, player);
  return {
    kind: 'local-web-dist',
    routeRevision: id,
    files: player.records.length,
  };
}

/** A profiler has two inventories, one of them instrumented. Neither ties the trace to dist. */
export function webProfile(root, commit) {
  const home = reviewFolder(root, 'output/bench-fury');
  const latest = readdirSync(home)
    .filter((dir) => /^web-launch-[\dTZ.-]+-[\w-]+$/.test(dir))
    .sort()
    .at(-1);
  if (!latest) return { kind: 'absent' };
  const dir = reviewFolder(home, latest);
  const env = reviewBytes(dir, 'environment.json');
  const bytes = reviewBytes(dir, 'build.json');
  const info = JSON.parse(env.toString('utf8'));
  const build = JSON.parse(bytes.toString('utf8'));
  assert.equal(info.target, 'web');
  return {
    kind: Array.isArray(build.privateFiles) ? 'instrumented' : 'unbound',
    sameHead: info.revision === commit,
    dirty: info.dirty !== false,
    environment: digest(env),
    inventory: digest(bytes),
  };
}

/** Separate a stale source fingerprint from a different game identity or platform. */
export function checkPlayerSource(stamp, target, game, inputs) {
  requireEvidence(stamp.target, target, 'wrong-player-target');
  requireEvidence(stamp.game, game, 'stale-game-identity');
  assert.match(stamp.inputs.digest, /^[a-f0-9]{64}$/);
  return isDeepStrictEqual(stamp.inputs, inputs)
    ? 'observed'
    : 'stale-player-sources';
}

function readApp(dir) {
  const files = new Map();
  for (const [name, node] of inspectTree(dir)) {
    if (node.kind === 'dir' || name === 'receipt.json') continue;
    assert.equal(node.kind, 'file');
    if (name !== 'app/buttercup.ico' && name !== 'app/buttercup.png')
      assert.match(
        name,
        /^app\/[\w@./-]+\.(?:m?js|cjs|css|html|json|wasm|webp|svg|avif|woff2|mp3|vtt|txt|zip)$/,
      );
    files.set(name, reviewBytes(dir, name));
  }
  return files;
}

function playerRecords(files, target, catalog) {
  const manifest = JSON.parse(files.get('app/player.json').toString('utf8'));
  assert.equal(manifest.target, target);
  const rows = manifest.files;
  const media = rows.filter(
    (r) => !/^\/(assets\/|index\.html$|unavailable\.html$)/.test(r.path),
  );
  requireEvidence(media, catalog, 'stale-media');
  const expected = new Set(
    [...files.keys()].filter((key) => key.startsWith('app/player/')),
  );
  for (const row of rows) {
    const name = 'app/player' + row.path;
    assert.ok(expected.delete(name));
    assert.equal(files.get(name).length, row.bytes);
    assert.equal(digest(files.get(name)), row.digest);
  }
  assert.equal(expected.size, 0);
  checkApplication(files, rows);
  return rows;
}

/** The launcher is copied directly. The generated preload still needs the independent build audit. */
export async function reviewDesktopSources(root, files) {
  const source = reviewFolder(root, 'apps/desktop/main');
  const copied = readdirSync(source).filter(
    (name) =>
      name === 'package.json' ||
      (name.endsWith('.mjs') && name !== 'preload.mjs'),
  );
  const launcher = new Set(['app/player.json', 'app/preload.cjs']);
  const icons = await desktopLauncherFiles(reviewBytes(root, LAUNCHER_ART));
  for (const [key, bytes] of icons) {
    launcher.add(key);
    requireEvidence(files.get(key), bytes, 'stale-launcher-source');
  }
  for (const name of copied) {
    const key = 'app/' + name;
    launcher.add(key);
    requireEvidence(
      files.get(key),
      reviewBytes(source, name),
      'stale-launcher-source',
    );
  }
  for (const path of files.keys())
    if (!path.startsWith('app/player/')) assert.ok(launcher.delete(path));
  assert.equal(launcher.size, 0);
}

/** Resolve only actual files. Deliveries refer to the hash of the entire parent receipt. */
export async function installedInventory(context, target) {
  const { root, game, catalog } = context;
  const out = reviewFolder(root, 'output');
  const dir = reviewFolder(out, target);
  const raw = reviewBytes(dir, 'receipt.json');
  const { stamp, files: rows } = JSON.parse(raw.toString('utf8'));
  const current = installedPlayerInputs(target);
  const status = checkPlayerSource(stamp, target, game, current);
  const files = readApp(dir);
  verifyPlayer(out, stamp, files);
  assert.match(stamp.host.platform, /^(?:win32|darwin|linux)$/);
  assert.match(stamp.host.arch, /^(?:x64|arm64|arm|ia32)$/);
  const summary = {
    status,
    builtOn: stamp.host.platform + '-' + stamp.host.arch,
    player: digest(raw),
    inputs: stamp.inputs.digest,
    ...(status === 'stale-player-sources' && { currentInputs: current.digest }),
    node: reportedVersion(stamp.host.node),
    vite: reportedVersion(stamp.host.vite),
  };
  if (target === 'youtube')
    return inspectPlayable(files, stamp.playables, catalog, summary);
  const records = playerRecords(files, target, catalog);
  if (target === 'mobile') {
    const host = mobileHost(files, records);
    for (const [key, value] of Object.entries(host))
      requireEvidence(stamp[key], value, 'stale-mobile-host');
  } else {
    if (status === 'observed') await reviewDesktopSources(root, files);
    const launcher = JSON.parse(files.get('app/package.json').toString('utf8'));
    assert.equal(launcher.engines.electron, stamp.electron);
    summary.version = reportedVersion(launcher.version);
  }
  return { summary, records, rows, stamp };
}

async function unpackedHash(item, sdk) {
  const hash = createHash('sha256');
  const page = item.name === 'index.html' ? [] : null;
  for await (const chunk of item.chunks()) {
    hash.update(chunk);
    page?.push(chunk);
  }
  if (page) {
    const html = Buffer.concat(page).toString('utf8');
    const tag = '<script src="' + sdk + '"></script>';
    assert.equal(html.split(tag).length, 2);
    assert.equal(html.indexOf('<script'), html.indexOf(tag));
  }
  return hash.digest('hex');
}

/** Stream every member through the owner's size and CRC verifier without extracting a ZIP. */
export async function inspectPlayable(files, play, catalog, summary = {}) {
  const zip = files.get('app/hoof-and-yeet.zip');
  assert.equal(files.size, 1);
  assert.equal(play.digest, digest(zip));
  assert.equal(play.zip, zip.length);
  assert.equal(play.sdk, 'https://www.youtube.com/game_api/v1');
  const members = archiveMembers(zip);
  assert.ok(members.length <= 8000);
  const media = new Map(catalog.map((row) => [row.path.slice(1), row.digest]));
  const names = new Set();
  const oversize = [];
  let total = 0;
  for (const item of members) {
    assert.ok(
      item.name.split('/').every((part) => /^[\w-][\w.-]*$/.test(part)),
    );
    assert.ok(!names.has(item.name.toLowerCase()));
    names.add(item.name.toLowerCase());
    assert.equal(item.mode, 0o100644);
    total += item.size;
    assert.ok(item.size < 30 * 1024 * 1024 && total < 250 * 1024 * 1024);
    if (item.size >= 524288) oversize.push(item.name);
    const hash = await unpackedHash(item, play.sdk);
    if (item.name === 'index.html' || item.name.startsWith('assets/')) continue;
    requireEvidence(media.get(item.name), hash, 'stale-playable-media');
    media.delete(item.name);
  }
  requireEvidence(media.size, 0, 'stale-playable-media');
  assert.ok(members.some((member) => member.name === 'index.html'));
  assert.equal(play.files, names.size);
  assert.equal(play.total, total);
  assert.deepEqual(play.oversize, oversize.sort(compareText));
  return {
    ...summary,
    kind: 'playables-zip',
    archive: play.digest,
    files: names.size,
    bytes: zip.length,
    total,
    largeMembers: oversize.length,
  };
}
