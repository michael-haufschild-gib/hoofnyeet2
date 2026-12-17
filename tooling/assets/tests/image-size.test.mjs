import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { imageSize } from '../image-size.mjs';
import { avifBytes, pngBytes, webpBytes } from './support/media.mjs';

const PUBLIC = join(import.meta.dirname, '..', '..', '..', 'public');

/** The size of a file under public/. */
function publicSize(path) {
  return imageSize(new Uint8Array(readFileSync(join(PUBLIC, path))));
}

void test('imageSize reads a PNG IHDR and the three WebP headers: extended VP8X, lossless VP8L and lossy VP8', () => {
  assert.deepEqual(imageSize(pngBytes(300, 200)), { w: 300, h: 200 });
  assert.deepEqual(imageSize(webpBytes('VP8X', 816, 628)), { w: 816, h: 628 });
  assert.deepEqual(imageSize(webpBytes('VP8L', 1024, 3)), { w: 1024, h: 3 });
  assert.deepEqual(imageSize(webpBytes('VP8 ', 640, 360)), { w: 640, h: 360 });
});

void test('imageSize of an AVIF takes the ispe of the primary item, not the first one listed, and swaps it under a quarter-turn irot', () => {
  assert.deepEqual(imageSize(avifBytes(640, 480)), { w: 640, h: 480 });
  assert.deepEqual(imageSize(avifBytes(640, 480, 1)), { w: 480, h: 640 });
  assert.deepEqual(imageSize(avifBytes(640, 480, 2)), { w: 640, h: 480 });
});

void test('imageSize refuses bytes that are no PNG, WebP or AVIF, and a WebP whose first chunk it cannot read', () => {
  assert.throws(
    () => imageSize(new Uint8Array(64)),
    /it is no PNG, WebP or AVIF/,
  );
  const odd = webpBytes('VP8X', 8, 8);
  odd.set([0x41, 0x4c, 0x50, 0x48], 12);
  assert.throws(() => imageSize(odd), /its first WebP chunk is "ALPH"/);
});

void test('imageSize reads the shipped wordmark, buttercup and faces sheet at the sizes the OS image tools report', () => {
  assert.deepEqual(publicSize('arcade/wordmark-816.webp'), { w: 816, h: 628 });
  assert.deepEqual(publicSize('arcade/wordmark-816.avif'), { w: 816, h: 628 });
  assert.deepEqual(publicSize('arcade/buttercup-864.avif'), { w: 864, h: 690 });
  assert.deepEqual(publicSize('arcade/faces.webp'), { w: 576, h: 384 });
});

void test('imageSize reads every WebP and AVIF under public/ at a positive size, so any of them can join a catalog', () => {
  const files = globSync('**/*.{webp,avif}', { cwd: PUBLIC });
  const unread = files.filter((path) => {
    const { w, h } = publicSize(path);
    return !(
      Number.isSafeInteger(w) &&
      Number.isSafeInteger(h) &&
      w > 0 &&
      h > 0
    );
  });
  assert.equal(files.length > 200, true);
  assert.deepEqual(unread, []);
});
