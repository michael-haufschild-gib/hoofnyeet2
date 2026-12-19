import assert from 'node:assert/strict';
import test from 'node:test';
import { AssetLoader, defineCatalog } from '../src/index.ts';
import {
  FakeMedia,
  fakePicture,
  FARM_BYTES,
  live,
  loaderOver,
  servedMedia,
  settle,
} from './support/fixture.ts';

const HAY = '/art/sprites/hay.webp';
const COIN = '/audio/coin.mp3';

/** A loader of a catalog with nothing in it, over media serving the hay picture and the coin sound. */
function bareLoader(): { loader: AssetLoader; media: FakeMedia } {
  const media = new FakeMedia()
    .route(HAY, fakePicture(12, 6, 40))
    .route(COIN, new Uint8Array(24).fill(3));
  const empty = defineCatalog({
    images: {},
    sounds: {},
    fonts: {},
    groups: {},
    sizes: {},
  });
  return { loader: new AssetLoader(empty, media), media };
}

void test('AssetLoader counts a shared bitmap once and keeps retained track bytes separate after closing it', async () => {
  const { loader } = bareLoader();
  const owner = {};
  const second = {};
  await Promise.all([
    loader.loadFile(HAY, 'image', { owner, signal: live() }),
    loader.loadFile(HAY, 'image', { owner: second, signal: live() }),
    loader.loadFile(COIN, 'audio', { owner, signal: live() }),
  ]);
  const retained = () => [
    loader.cpuBytesOf('image'),
    loader.cpuBytesOf('audio'),
    loader.cpuBytes,
  ];
  assert.deepEqual(retained(), [328, 24, 352]);
  loader.bitmap(HAY)?.close();
  assert.deepEqual(retained(), [40, 24, 64]);
  loader.release(owner);
  assert.deepEqual(retained(), [40, 0, 40]);
  loader.release(second);
  assert.deepEqual(retained(), [0, 0, 0]);
});

void test('AssetLoader.loadFile of a picture no catalog lists fetches its path once, reports it loaded under its path, and keeps its bytes and an open bitmap read by that path', async () => {
  const { loader, media } = bareLoader();
  const report = await loader.loadFile(HAY, 'image', {
    owner: {},
    signal: live(),
  });
  assert.deepEqual(report, {
    group: HAY,
    outcome: 'loaded',
    loaded: [HAY],
    failed: [],
    aborted: [],
  });
  assert.deepEqual(media.requests, [HAY]);
  const bitmap = loader.bitmap(HAY);
  assert.deepEqual([bitmap?.width, bitmap?.height], [12, 6]);
  assert.equal(loader.encoded(HAY)?.length, 40);
  assert.equal(loader.cpuBytes, 40 + 4 * 12 * 6);
});

void test('AssetLoader.loadFile of a sound keeps its encoded bytes and no bitmap', async () => {
  const { loader } = bareLoader();
  const report = await loader.loadFile(COIN, 'audio', {
    owner: {},
    signal: live(),
  });
  assert.equal(report.outcome, 'loaded');
  assert.equal(loader.bitmap(COIN), null);
  assert.deepEqual(loader.encoded(COIN), new Uint8Array(24).fill(3));
});

void test('two owners loading one file at once share one request, and the file stays until both release it, its bitmap closed then', async () => {
  const { loader, media } = bareLoader();
  const [run, rerun] = [{}, {}];
  media.holdRequests();
  const loads = Promise.all([
    loader.loadFile(HAY, 'image', { owner: run, signal: live() }),
    loader.loadFile(HAY, 'image', { owner: rerun, signal: live() }),
  ]);
  await settle();
  assert.equal(media.requested(HAY), 1);
  media.answerRequests();
  const reports = await loads;
  assert.deepEqual(
    reports.map((report) => report.outcome),
    ['loaded', 'loaded'],
  );
  loader.release(run);
  assert.equal(loader.bitmap(HAY)?.width, 12);
  loader.release(rerun);
  assert.equal(loader.bitmap(HAY), null);
  assert.equal(loader.encoded(HAY), null);
  assert.deepEqual(
    media.bitmaps.map((bitmap) => bitmap.open),
    [false],
  );
});

void test('a file load whose signal aborts resolves aborted with the file unloaded, and a later load requests it afresh', async () => {
  const { loader, media } = bareLoader();
  const stop = new AbortController();
  media.holdRequests();
  const first = loader.loadFile(HAY, 'image', {
    owner: {},
    signal: stop.signal,
  });
  await settle();
  stop.abort();
  const report = await first;
  assert.deepEqual([report.outcome, report.aborted], ['aborted', [HAY]]);
  assert.equal(loader.bitmap(HAY), null);
  media.answerRequests();
  const again = await loader.loadFile(HAY, 'image', {
    owner: {},
    signal: live(),
  });
  assert.equal(again.outcome, 'loaded');
  assert.equal(media.requested(HAY), 2);
});

void test('a file answering 404 fails after three attempts with its path as id and its url, and is not kept', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { loader, media } = bareLoader();
  media.route(HAY, 404);
  const done = loader.loadFile(HAY, 'image', { owner: {}, signal: live() });
  for (const ms of [0, 500, 1500]) {
    t.mock.timers.tick(ms);
    await settle();
    await settle();
  }
  const report = await done;
  assert.equal(report.outcome, 'failed');
  assert.deepEqual(report.failed, [
    {
      id: HAY,
      url: HAY,
      reason: 'http',
      status: 404,
      attempts: 3,
      message: 'HTTP 404',
    },
  ]);
  assert.equal(loader.bitmap(HAY), null);
  assert.equal(media.requested(HAY), 3);
});

void test('a catalog loader also loads files beside its groups, and refuses a file path a catalog entry already holds with another kind', async () => {
  const media = servedMedia().route(HAY, fakePicture(12, 6, 40));
  const loader = loaderOver(media);
  const owner = {};
  await loader.load('farm', { owner, signal: live() });
  await loader.loadFile(HAY, 'image', { owner, signal: live() });
  assert.deepEqual(loader.encoded('farm'), FARM_BYTES);
  assert.equal(loader.bitmap(HAY)?.width, 12);
  assert.throws(
    () => loader.loadFile(HAY, 'audio', { owner, signal: live() }),
    /\[AGENT FIX\]: loadFile\(\/art\/sprites\/hay\.webp, 'audio'\) names the image entry/,
  );
  loader.release(owner);
  assert.equal(loader.cpuBytes, 0);
});

void test('an encoded picture reserves only its bytes and two Play owners share one bounded decode without another fetch', async () => {
  const { loader, media } = bareLoader();
  const [title, run, next] = [{}, {}, {}];
  const held = await loader.loadFile(HAY, 'image', {
    owner: title,
    signal: live(),
    images: 'encoded',
  });
  assert.deepEqual(held.loaded, [HAY]);
  assert.equal(loader.cpuBytesOf('image'), 40);
  assert.equal(loader.bitmap(HAY), null);
  assert.equal(media.bitmaps.length, 0);
  media.holdDecodes();
  const promoted = Promise.all(
    [run, next].map((owner) =>
      loader.loadFile(HAY, 'image', { owner, signal: live() }),
    ),
  );
  loader.release(title);
  await settle();
  assert.equal(media.heldDecodes, 1);
  media.finishDecodes();
  assert.deepEqual(
    (await promoted).map((r) => r.outcome),
    ['loaded', 'loaded'],
  );
  assert.deepEqual(media.requests, [HAY]);
  assert.equal(loader.bitmap(HAY)?.width, 12);
  loader.release(run);
  assert.equal(loader.cpuBytesOf('image'), 328);
  loader.release(next);
  assert.equal(loader.cpuBytes, 0);
});

void test('Play joins a pending encoded picture before the title leaves and gets the shared bitmap once', async () => {
  const { loader, media } = bareLoader();
  const title = {};
  const run = {};
  media.holdRequests();
  const warm = loader.loadFile(HAY, 'image', {
    owner: title,
    signal: live(),
    images: 'encoded',
  });
  await settle();
  const play = loader.loadFile(HAY, 'image', { owner: run, signal: live() });
  loader.release(title);
  media.answerRequests();
  assert.equal((await warm).outcome, 'aborted');
  assert.equal((await play).outcome, 'loaded');
  assert.deepEqual(media.requests, [HAY]);
  assert.equal(media.bitmaps.length, 1);
  assert.equal(loader.bitmap(HAY)?.height, 6);
  loader.release(run);
  assert.equal(loader.cpuBytes, 0);
});

void test('aborting a promoted decode restores the title reservation and closes only the retired bitmap', async () => {
  const { loader, media } = bareLoader();
  const title = {};
  const next = {};
  await loader.loadFile(HAY, 'image', {
    owner: title,
    signal: live(),
    images: 'encoded',
  });
  media.holdDecodes();
  const cancel = new AbortController();
  const first = loader.loadFile(HAY, 'image', {
    owner: {},
    signal: cancel.signal,
  });
  await settle();
  assert.equal(media.heldDecodes, 1);
  cancel.abort();
  assert.equal((await first).outcome, 'aborted');
  assert.equal(loader.cpuBytesOf('image'), 40);
  const again = loader.loadFile(HAY, 'image', { owner: next, signal: live() });
  loader.release(title);
  media.finishDecodes();
  assert.equal((await again).outcome, 'loaded');
  assert.deepEqual(media.requests, [HAY]);
  assert.deepEqual(
    media.bitmaps.map((bitmap) => bitmap.open),
    [false, true],
  );
  loader.release(next);
  assert.equal(loader.cpuBytes, 0);
});

void test('a corrupted encoded picture fetches fresh bytes at the first retry and never attaches the bad copy', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { loader, media } = bareLoader();
  const title = {};
  media.route(HAY, new Uint8Array(40), fakePicture(16, 8, 48));
  await loader.loadFile(HAY, 'image', {
    owner: title,
    signal: live(),
    images: 'encoded',
  });
  const play = loader.loadFile(HAY, 'image', { owner: {}, signal: live() });
  loader.release(title);
  await settle();
  assert.equal(loader.bitmap(HAY), null);
  assert.equal(media.requested(HAY), 1);
  t.mock.timers.tick(500);
  await settle();
  assert.equal((await play).outcome, 'loaded');
  assert.equal(loader.bitmap(HAY)?.width, 16);
  assert.equal(media.requested(HAY), 2);
  assert.equal(loader.encoded(HAY)?.length, 48);
});

void test('promoting a full crowd of reservations respects the same six places as ordinary downloads', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const title = {};
  const run = {};
  await loader.load('crowd', {
    owner: title,
    signal: live(),
    images: 'encoded',
  });
  assert.equal(media.bitmaps.length, 0);
  assert.equal(loader.cpuBytesOf('image'), 80);
  media.holdDecodes();
  const crowd = loader.load('crowd', { owner: run, signal: live() });
  loader.release(title);
  await settle();
  assert.equal(media.heldDecodes, 6);
  media.finishDecodes();
  assert.equal((await crowd).loaded.length, 10);
  assert.equal(media.requests.length, 10);
  assert.equal(media.bitmaps.length, 10);
  loader.release(run);
  assert.equal(loader.cpuBytes, 0);
});
