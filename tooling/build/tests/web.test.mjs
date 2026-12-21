import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { rendererFiles } from '../renderer.mjs';
import { webCandidate, webRehearsal } from '../web-candidate.mjs';

const wasm = '/assets/physics-FF4ba4_F.wasm';
function site(t, rev = '11111111', sentence = 'A') {
  const root = mkdtempSync(join(tmpdir(), 'kiln-web-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pub = join(root, 'public');
  const out = join(root, 'dist');
  function write(base, path, value) {
    const file = join(base, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, value);
  }
  const js = '/assets/tour-' + rev + '.js';
  const css = '/assets/title-' + rev + '.css';
  const html = '<script type="module" crossorigin src="' + js + '"></script>';
  write(pub, 'favicon.svg', 'title ' + sentence);
  write(pub, 'audio/bell.mp3', '0123456789');
  write(pub, 'art/hero.webp', 'hero ' + sentence);
  const build = rendererFiles(
    pub,
    [
      { type: 'asset', fileName: 'index.html', source: html },
      { type: 'chunk', fileName: js.slice(1), code: 'play' + sentence + '()' },
      {
        type: 'asset',
        fileName: css.slice(1),
        source: '.title-' + sentence + '{}',
      },
      {
        type: 'asset',
        fileName: wasm.slice(1),
        source: Buffer.from([0, 97, 115, 109]),
      },
    ],
    'web',
  );
  for (const [key, data] of build.files)
    write(out, key.slice('app/player/'.length), data);
  const version = (path) =>
    build.records.find((file) => file.path === path).url;
  return {
    release: () => webCandidate(out, build),
    out,
    js,
    css,
    html,
    art: version('/art/hero.webp'),
    audio: version('/audio/bell.mp3'),
  };
}

function service(t) {
  const first = site(t);
  const next = site(t, '22222222', 'B');
  const player = webRehearsal(first.release());
  const get = (url, headers = {}, method = 'GET') =>
    player.serve({ url, headers, method });
  return { first, next, player, get };
}

void test('the local browser rehearsal exposes new immutable bytes first and keeps both lazy imports and media revisions on rollback', (t) => {
  const { first: a, next: b, player, get } = service(t);
  assert.throws(() => player.activate(), /stage/);
  const initial = get('/?visit=1');
  assert.equal(initial.headers['Cache-Control'], 'no-cache');
  assert.equal(initial.data.toString(), a.html);
  assert.equal(get(b.js).status, 404);
  player.stage(b.release());
  assert.equal(get(b.js).data.toString(), 'playB()');
  assert.equal(get('/index.html').data.toString(), a.html);
  assert.equal(get('/favicon.svg').data.toString(), 'title A');
  const check = (file) => {
    const shell = get('/');
    assert.equal(shell.data.toString(), file.html);
    assert.equal(
      get('/favicon.svg').data.toString(),
      file === b ? 'title B' : 'title A',
    );
    assert.equal(get(a.js + '?retry=2').data.toString(), 'playA()');
    assert.equal(get(b.js + '?retry=1').data.toString(), 'playB()');
    assert.equal(get(a.art).data.toString(), 'hero A');
    assert.equal(get(b.art).data.toString(), 'hero B');
    assert.equal(get('/art/hero.webp').status, 404);
    assert.equal(get(a.art + '&retry=1').status, 404);
  };
  player.activate();
  check(b);
  assert.equal(get('/', { 'if-none-match': initial.headers.ETag }).status, 200);
  player.rollback();
  check(a);
  const cached = get('/', { 'if-none-match': initial.headers.ETag });
  assert.equal(cached.status, 304);
  assert.equal(cached.data, undefined);
});

void test('an altered immutable URL cancels the entire staging step without changing the running page', (t) => {
  const { first, next, player, get } = service(t);
  const broken = site(t, '11111111', 'mutated');
  assert.throws(
    () => player.stage(broken.release()),
    /Immutable URL collision/,
  );
  assert.equal(get(broken.art).status, 404);
  assert.equal(get(first.js).data.toString(), 'playA()');
  assert.equal(get('/').data.toString(), first.html);
  player.stage(next.release());
  player.activate();
  assert.equal(get('/').data.toString(), next.html);
});

void test('a stale, missing or extra file in the browser distribution fails before the shell is offered', (t) => {
  const { out, js, release } = site(t);
  const stray = join(out, 'private.txt');
  writeFileSync(stray, 'extra');
  assert.throws(release, /Unexpected web output/);
  unlinkSync(stray);
  writeFileSync(join(out, js), 'truncated');
  assert.throws(release, /Stale web output/);
  unlinkSync(join(out, js));
  assert.throws(release, /Missing production web files/);
});

void test('the browser responds to gzip, identity and revalidation with representation-specific headers and executable types', (t) => {
  const { first, get } = service(t);
  for (const [file, type] of [
    [first.js, 'text/javascript'],
    [first.css, 'text/css'],
    [wasm, 'application/wasm'],
  ]) {
    const raw = get(file, { 'accept-encoding': 'gzip;q=0, identity' });
    const zipped = get(file, { 'accept-encoding': 'gzip, br' });
    assert.equal(raw.headers['Content-Encoding'], undefined);
    assert.equal(zipped.headers['Content-Encoding'], 'gzip');
    assert.equal(zipped.headers.Vary, 'Accept-Encoding');
    assert.equal(zipped.headers['Content-Type'], type);
    assert.equal(
      zipped.headers['Cache-Control'],
      'public, max-age=31536000, immutable',
    );
    assert.deepEqual(gunzipSync(zipped.data), raw.data);
    assert.notEqual(zipped.headers.ETag, raw.headers.ETag);
    const check = get(file, {
      'accept-encoding': 'gzip',
      'if-none-match': zipped.headers.ETag,
    });
    assert.equal(check.status, 304);
    assert.equal(check.headers.Vary, 'Accept-Encoding');
  }
});

void test('a browser seeking music receives the exact bytes and a failed range never turns into HTML', (t) => {
  const { first, get } = service(t);
  const url = first.audio;
  const part = get(url, { range: 'bytes=2-5' });
  assert.equal(part.status, 206);
  assert.equal(part.data.toString(), '2345');
  assert.equal(part.headers['Content-Range'], 'bytes 2-5/10');
  assert.equal(part.headers['Content-Length'], 4);
  assert.equal(part.headers['Content-Type'], 'audio/mpeg');
  assert.equal(get(url, { range: 'bytes=-3' }).data.toString(), '789');
  assert.equal(get(url, { range: 'bytes=9-' }).data.toString(), '9');
  assert.equal(
    get(url, { range: 'bytes=1-2', 'if-range': '"stale"' }).status,
    200,
  );
  const miss = get(url, { range: 'bytes=10-' });
  assert.equal(miss.status, 416);
  assert.equal(miss.headers['Content-Range'], 'bytes */10');
  const head = get(url, {}, 'HEAD');
  assert.equal(head.data, undefined);
  assert.equal(head.headers['Content-Length'], 10);
  assert.equal(get(url, {}, 'POST').status, 405);
  assert.equal(get('/audio/bell.mp3?v=missing').status, 404);
});
