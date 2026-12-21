import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { digest } from '../../portable/identity.mjs';
import { rendererFiles } from '../renderer.mjs';

function sample(t) {
  const dir = mkdtempSync(join(tmpdir(), 'hoof-renderer-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  mkdirSync(join(dir, 'art'));
  writeFileSync(join(dir, 'art/pony.webp'), 'pony');
  writeFileSync(join(dir, 'favicon.svg'), 'favicon');
  const output = [
    { type: 'chunk', fileName: 'assets/player-1234_aZ9.js', code: 'start' },
    { type: 'asset', fileName: 'assets/fury-ffd1234a.css', source: 'style' },
    {
      type: 'asset',
      fileName: 'assets/rapier-F_3vug-0.wasm',
      source: new Uint8Array([2, 3]),
    },
    { type: 'asset', fileName: 'index.html', source: 'entry' },
  ];
  return { dir, output };
}

void test('the renderer stamps all Vite and public files in ordinal order and preserves binary bytes and exact public versions', (t) => {
  const { dir, output } = sample(t);
  const { files, records } = rendererFiles(dir, output);
  assert.deepEqual(
    records.map(({ url, type }) => [url, type]),
    [
      ['/art/pony.webp?v=' + digest('pony').slice(0, 12), 'image/webp'],
      ['/assets/fury-ffd1234a.css', 'text/css'],
      ['/assets/player-1234_aZ9.js', 'text/javascript'],
      ['/assets/rapier-F_3vug-0.wasm', 'application/wasm'],
      ['/favicon.svg', 'image/svg+xml'],
      ['/index.html', 'text/html'],
    ],
  );
  assert.deepEqual(
    files.get('app/player/assets/rapier-F_3vug-0.wasm'),
    Buffer.from([2, 3]),
  );
  assert.deepEqual(records[5], {
    path: '/index.html',
    url: '/index.html',
    type: 'text/html',
    bytes: 5,
    digest: digest('entry'),
  });
  assert.deepEqual(rendererFiles(dir, output.reverse()).records, records);
});

void test('a repeated, debug, unmapped or escaping renderer file fails production assembly', (t) => {
  const { dir, output } = sample(t);
  const asset = (fileName, source = 'more') => ({
    type: 'asset',
    fileName,
    source,
  });
  for (const file of [
    output[0],
    asset('favicon.svg'),
    asset('assets/bad-01234567.js', '__kiln'),
    asset('assets/bad-01234567.js', '__fury'),
    asset('assets/key.pem'),
    asset('../index.html'),
    asset('out.js'),
  ])
    assert.throws(
      () => rendererFiles(dir, [...output, file]),
      /Invalid|Unmapped|Duplicate|Debug/,
    );
  writeFileSync(join(dir, 'secret.txt'), 'do not copy');
  assert.throws(() => rendererFiles(dir, output), /Unmapped/);
});

void test('a public file hiding in a bundle-owned path fails even with a supported media type', (t) => {
  const { dir, output } = sample(t);
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets/extra-01234567.js'), 'other');
  assert.throws(() => rendererFiles(dir, output), /Unmapped/);
});
