import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fakePicture,
  loaderOver,
  servedMedia,
  live,
} from './support/fixture.ts';

const PAGE = '/paper.webp';
const part = { x: 0, y: 3, w: 10, h: 5 };
function setup() {
  const media = servedMedia().route(PAGE, fakePicture(10, 12, 24));
  const files = loaderOver(media);
  const book = (crop?: typeof part) => {
    const owner = {};
    const done = files.loadFile(PAGE, 'image', { owner, signal: live(), crop });
    return { done, release: () => files.release(owner) };
  };
  return { media, files, book };
}

void test('a cropped file joining an encoded preview keeps one request and restores only its rows', async () => {
  const { media, files, book } = setup();
  const title = {};
  media.holdRequests();
  const request = files.loadFile(PAGE, 'image', {
    owner: title,
    signal: live(),
    images: 'encoded',
  });
  const run = book(part);
  const other = book({ ...part });
  files.release(title);
  media.answerRequests();
  assert.equal((await request).outcome, 'aborted');
  assert.equal((await run.done).outcome, 'loaded');
  assert.equal((await other.done).outcome, 'loaded');
  assert.equal(files.cpuBytes, 24 + 10 * 5 * 4);
  assert.deepEqual(files.crop(PAGE), part);
  files.bitmap(PAGE)?.close();
  run.release();
  assert.equal(files.cpuBytes, 24);
  const rebuilt = await files.redecode(PAGE);
  assert.deepEqual([rebuilt.width, rebuilt.height], [10, 5]);
  assert.equal(media.requested(PAGE), 1);
  assert.equal(media.bitmaps.length, 2);
  other.release();
  assert.deepEqual([files.cpuBytes, rebuilt.width], [0, 0]);
});

void test('a full page takes precedence and retired crops cannot leak to a new owner or its restore', async () => {
  const { media, files, book } = setup();
  const first = book();
  const second = book(part);
  await Promise.all([first.done, second.done]);
  assert.equal(files.bitmap(PAGE)?.height, 12);
  assert.equal(files.crop(PAGE), undefined);
  first.release();
  second.release();
  const strip = book(part);
  await strip.done;
  files.bitmap(PAGE)?.close();
  assert.throws(() => book(), /incompatible/);
  assert.throws(() => book({ ...part, y: 4 }), /incompatible/);
  media.holdDecodes();
  const old = files.redecode(PAGE);
  strip.release();
  const next = book();
  media.finishDecodes();
  await assert.rejects(old, /released/);
  await next.done;
  assert.equal(files.bitmap(PAGE)?.height, 12);
  assert.equal(files.crop(PAGE), undefined);
  files.bitmap(PAGE)?.close();
  assert.equal((await files.redecode(PAGE)).height, 12);
  next.release();
  assert.equal(media.requested(PAGE), 3);
  assert.equal(files.cpuBytes, 0);
});

void test('cancelling a visit during a shared download leaves the encoded preview available to another cast', async () => {
  const { media, files, book } = setup();
  media.holdRequests();
  const preview = {};
  const reserved = files.loadFile(PAGE, 'image', {
    owner: preview,
    signal: live(),
    images: 'encoded',
  });
  const abandoned = book(part);
  abandoned.release();
  media.answerRequests();
  assert.equal((await abandoned.done).outcome, 'aborted');
  assert.equal((await reserved).outcome, 'loaded');
  assert.equal(media.bitmaps.length, 0);
  const actor = book({ ...part, y: 7 });
  assert.equal((await actor.done).outcome, 'loaded');
  assert.deepEqual(files.crop(PAGE), { ...part, y: 7 });
  assert.equal(media.requested(PAGE), 1);
  actor.release();
  files.release(preview);
  assert.equal(files.cpuBytes, 0);
});
