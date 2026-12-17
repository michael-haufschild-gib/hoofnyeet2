import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FakeBitmap,
  FARM_BYTES,
  FARM_CPU_BYTES,
  live,
  loaderOver,
  servedMedia,
  settle,
} from './support/fixture.ts';

void test('AssetLoader.load of a group fetches each entry once, keeps pictures as bytes and open bitmaps and sounds as bytes, and reports every id loaded', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const progress: [number, number][] = [];
  const report = await loader.load('farm', {
    owner: {},
    signal: live(),
    progress: (settled, of) => progress.push([settled, of]),
  });
  assert.deepEqual(report, {
    group: 'farm',
    outcome: 'loaded',
    loaded: ['faces', 'pony', 'farm'],
    failed: [],
    aborted: [],
  });
  assert.deepEqual(media.requests, [
    '/arcade/faces.webp',
    '/art/pony.webp',
    '/audio/farm.mp3',
  ]);
  assert.deepEqual(progress, [
    [1, 3],
    [2, 3],
    [3, 3],
  ]);
  const faces = loader.bitmap('faces');
  assert.deepEqual([faces?.width, faces?.height], [30, 20]);
  assert.equal(loader.bitmap('farm'), null);
  assert.deepEqual(loader.encoded('farm'), FARM_BYTES);
  assert.equal(loader.encoded('pony')?.length, 32);
  assert.equal(loader.cpuBytes, FARM_CPU_BYTES);
});

void test('AssetLoader.load of a group whose entries are all held already makes no request and reports them loaded for the new owner too', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  await loader.load('farm', { owner: {}, signal: live() });
  const second = {};
  const report = await loader.load('farm', { owner: second, signal: live() });
  assert.equal(media.requests.length, 3);
  assert.deepEqual(report.loaded, ['faces', 'pony', 'farm']);
  assert.equal(report.outcome, 'loaded');
});

void test('two loads that want the same picture at once share one request, and the picture stays until both owners release it', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const [boot, farm] = [{}, {}];
  media.holdRequests();
  const loads = Promise.all([
    loader.load('boot', { owner: boot, signal: live() }),
    loader.load('farm', { owner: farm, signal: live() }),
  ]);
  await settle();
  assert.equal(media.requested('/arcade/faces.webp'), 1);
  assert.equal(media.heldRequests, 4);
  media.answerRequests();
  const [first, second] = await loads;
  assert.deepEqual(first.loaded, ['bold', 'faces']);
  assert.deepEqual(second.loaded, ['faces', 'pony', 'farm']);
  loader.release(boot);
  assert.equal(loader.bitmap('faces')?.width, 30);
  loader.release(farm);
  assert.equal(loader.bitmap('faces'), null);
  assert.equal(loader.cpuBytes, 0);
  const closed = media.bitmaps.filter((bitmap) => !bitmap.open);
  assert.equal(closed.length, 2);
});

void test('AssetLoader runs at most six requests at once across its loads, starting the rest in order as places free', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  media.holdRequests();
  const load = loader.load('crowd', { owner: {}, signal: live() });
  await settle();
  assert.deepEqual(
    media.requests,
    [0, 1, 2, 3, 4, 5].map((n) => `/arcade/fan-${n}.webp`),
  );
  assert.equal(media.heldRequests, 6);
  media.answerRequests();
  media.holdRequests();
  await settle();
  assert.deepEqual(
    media.requests.slice(6),
    [6, 7, 8, 9].map((n) => `/arcade/fan-${n}.webp`),
  );
  assert.equal(media.heldRequests, 4);
  media.answerRequests();
  const report = await load;
  assert.equal(report.loaded.length, 10);
  assert.equal(report.outcome, 'loaded');
});

void test('a font registers its face under the catalog family and weight, keeps no bytes, and stays registered after its owner releases it', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const owner = {};
  await loader.load('boot', { owner, signal: live() });
  assert.deepEqual(media.faces, [
    { family: 'Nunito', weight: '700', bytes: 16 },
  ]);
  assert.equal(loader.encoded('bold'), null);
  loader.release(owner);
  const again = await loader.load('boot', { owner, signal: live() });
  assert.deepEqual(again.loaded, ['bold', 'faces']);
  assert.equal(media.requested('/fonts/bold.woff2'), 1);
  assert.equal(media.requested('/arcade/faces.webp'), 2);
  assert.equal(media.faces.length, 1);
});

void test('FakeBitmap reads 0 by 0 once closed, as a closed ImageBitmap does, which bitmap() treats as not held', () => {
  const bitmap = new FakeBitmap(3, 2);
  bitmap.close();
  assert.deepEqual([bitmap.width, bitmap.height, bitmap.open], [0, 0, false]);
});
