import assert from 'node:assert/strict';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { digest, pretty } from '../portable/identity.mjs';
import { relativeModule } from '../portable/source.mjs';
import { checkApplication } from './renderer.mjs';

function compareTree(outDir, records) {
  assert.ok(
    lstatSync(outDir).isDirectory(),
    'Expected a directory containing the production web build',
  );
  const left = new Map(records.map((r) => [r.path, r]));
  for (const entry of readdirSync(outDir, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (entry.isDirectory()) continue;
    const file = join(entry.parentPath, entry.name);
    const path = '/' + relativeModule(outDir, file);
    const record = left.get(path);
    assert.ok(entry.isFile() && record, 'Unexpected web output ' + path);
    assert.equal(
      digest(readFileSync(file)),
      record.digest,
      'Stale web output ' + path,
    );
    left.delete(path);
  }
  assert.deepEqual([...left.keys()], [], 'Missing production web files');
}

function representation(data) {
  return { data, etag: '"' + digest(data) + '"' };
}

const shell = '/index.html';
const revalidate = new Set([shell, '/favicon.svg']);
const compress = new Set([
  'text/html',
  'text/javascript',
  'text/css',
  'application/wasm',
  'application/json',
  'image/svg+xml',
]);

/** Verify dist against a new build and pin exact media revisions before any shell switch. */
export function webCandidate(outDir, { files, records }) {
  checkApplication(files, records);
  compareTree(outDir, records);
  const routes = new Map();
  for (const record of records) {
    const body = files.get('app/player' + record.path);
    const raw = representation(body);
    const gzip = compress.has(record.type)
      ? representation(gzipSync(body))
      : undefined;
    routes.set(record.url, { raw, gzip, type: record.type });
  }
  return { id: digest(pretty(records)), routes };
}

function requestKey(url) {
  if (/^\/(?:index\.html)?(?:\?|$)/.test(url)) return shell;
  // Vite's failed import retry retains the original content-hashed chunk.
  if (/^\/assets\/[\w.-]+\.js\?retry=\d+$/.test(url)) return url.split('?')[0];
  return url;
}

function zipWeight(header) {
  let fallback = 0;
  for (const part of (header ?? '').split(',')) {
    const [name, quality] = part
      .toLowerCase()
      .trim()
      .split(/\s*;\s*q\s*=\s*/);
    const value = quality === undefined ? 1 : Number(quality);
    if (name === 'gzip') return value;
    if (name === '*') fallback = value;
  }
  return fallback;
}

function rangeFor(range, bytes) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  if (!match || (!match[1] && !match[2])) return;
  const first = match[1]
    ? Number(match[1])
    : Math.max(0, bytes - Number(match[2]));
  const last =
    match[1] && match[2] ? Math.min(Number(match[2]), bytes - 1) : bytes - 1;
  if (first <= last) return [first, last];
}

function finish(status, headers = {}, data) {
  return { status, headers, data };
}

function matches(headers, etag) {
  return headers['if-none-match']
    ?.split(',')
    .some(
      (tag) => tag.trim().replace(/^W\//, '') === etag || tag.trim() === '*',
    );
}

function audioRange(method, headers, common, data) {
  if (method !== 'GET' || !headers.range) return;
  const condition = headers['if-range'];
  if (condition && condition !== common.ETag) return;
  const length = data.length;
  const range = rangeFor(headers.range, length);
  if (!range)
    return finish(416, {
      'Content-Range': 'bytes */' + length,
      'Cache-Control': 'no-store',
    });
  const [first, last] = range;
  return finish(
    206,
    {
      ...common,
      'Content-Length': last - first + 1,
      'Content-Range': 'bytes ' + first + '-' + last + '/' + length,
    },
    data.subarray(first, last + 1),
  );
}

function answer(file, key, { method, headers }) {
  const zipped = file.gzip && zipWeight(headers['accept-encoding']) > 0;
  const { data, etag } = zipped ? file.gzip : file.raw;
  const cache = revalidate.has(key)
    ? 'no-cache'
    : 'public, max-age=31536000, immutable';
  const common = {
    ETag: etag,
    'Cache-Control': cache,
    'Content-Type': file.type,
    'X-Content-Type-Options': 'nosniff',
    ...(file.gzip ? { Vary: 'Accept-Encoding' } : {}),
    ...(zipped ? { 'Content-Encoding': 'gzip' } : {}),
  };
  if (matches(headers, etag)) return finish(304, common);
  const length = data.length;
  if (file.type === 'audio/mpeg') {
    common['Accept-Ranges'] = 'bytes';
    const partial = audioRange(method, headers, common, data);
    if (partial) return partial;
  }
  return finish(
    200,
    { ...common, 'Content-Length': length },
    method === 'HEAD' ? undefined : data,
  );
}

// Detect every collision before retaining even the first new URL.
function mergeReleases(immutable, next) {
  for (const [url, file] of next.routes) {
    const old = immutable.get(url);
    if (old && !revalidate.has(url))
      assert.equal(
        old.raw.etag,
        file.raw.etag,
        'Immutable URL collision ' + url,
      );
  }
  for (const [url, file] of next.routes)
    if (!immutable.has(url) && !revalidate.has(url)) immutable.set(url, file);
}

/** Keep one pair of releases in memory. Open tabs from either can still make their first lazy request. */
export function webRehearsal(initial) {
  let second;
  let active = initial;
  const immutable = new Map(initial.routes);
  return {
    stage(next) {
      assert.ok(
        !second,
        'Already staged two builds. Restart the preview for another pair.',
      );
      assert.notEqual(next.id, initial.id, 'Build already active');
      mergeReleases(immutable, next);
      second = next;
    },
    activate() {
      assert.ok(second, 'First stage a second build');
      active = second;
      return active.id;
    },
    rollback() {
      active = initial;
      return active.id;
    },
    serve(request) {
      if (!['GET', 'HEAD'].includes(request.method))
        return finish(405, { Allow: 'GET, HEAD' });
      const key = requestKey(request.url);
      const file = (revalidate.has(key) ? active.routes : immutable).get(key);
      return file
        ? answer(file, key, request)
        : finish(404, { 'Cache-Control': 'no-store' });
    },
  };
}
