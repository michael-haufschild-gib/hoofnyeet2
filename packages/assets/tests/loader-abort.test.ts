import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FARM_CPU_BYTES,
  live,
  loaderOver,
  servedMedia,
  settle,
} from './support/fixture.ts';

const FARM_URLS = ['/arcade/faces.webp', '/art/pony.webp', '/audio/farm.mp3'];

void test('aborting a load mid-request resolves it at once as aborted, cancels the requests no other load waits for, and keeps nothing', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const stop = new AbortController();
  media.holdRequests();
  const done = loader.load('farm', { owner: {}, signal: stop.signal });
  await settle();
  assert.equal(media.heldRequests, 3);
  stop.abort();
  const report = await done;
  assert.deepEqual(report, {
    group: 'farm',
    outcome: 'aborted',
    loaded: [],
    failed: [],
    aborted: ['faces', 'pony', 'farm'],
  });
  await settle();
  assert.equal(media.heldRequests, 0);
  media.answerRequests();
  await settle();
  assert.equal(loader.cpuBytes, 0);
  assert.equal(loader.bitmap('faces'), null);
});

void test('a load whose signal is already aborted requests nothing and reports every id of the group aborted', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const report = await loader.load('boot', {
    owner: {},
    signal: AbortSignal.abort(),
  });
  assert.deepEqual(report.aborted, ['bold', 'faces']);
  assert.equal(report.outcome, 'aborted');
  assert.deepEqual(media.requests, []);
});

void test('when one of two loads sharing a picture aborts, the request carries on for the other, whose owner alone then holds it', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const [boot, farm] = [{}, {}];
  const stop = new AbortController();
  media.holdRequests();
  const first = loader.load('boot', { owner: boot, signal: stop.signal });
  const second = loader.load('farm', { owner: farm, signal: live() });
  await settle();
  stop.abort();
  assert.deepEqual((await first).aborted, ['bold', 'faces']);
  await settle();
  assert.equal(media.heldRequests, 3);
  media.answerRequests();
  assert.equal((await second).outcome, 'loaded');
  assert.equal(media.requested('/arcade/faces.webp'), 1);
  assert.equal(media.faces.length, 0);
  loader.release(farm);
  assert.equal(loader.bitmap('faces'), null);
  assert.equal(loader.cpuBytes, 0);
});

void test('release(owner) during its load cancels the requests and the load resolves aborted, with what had loaded freed', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const owner = {};
  media.holdRequests();
  const done = loader.load('farm', { owner, signal: live() });
  await settle();
  loader.release(owner);
  const report = await done;
  assert.equal(report.outcome, 'aborted');
  assert.deepEqual(report.aborted, ['faces', 'pony', 'farm']);
  await settle();
  assert.equal(media.heldRequests, 0);
  assert.equal(loader.cpuBytes, 0);
});

void test('a picture whose decode finishes after its load was aborted has its late bitmap closed, while the sound that had loaded stays held', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const stop = new AbortController();
  media.holdDecodes();
  const done = loader.load('farm', { owner: {}, signal: stop.signal });
  await settle();
  assert.equal(media.heldDecodes, 2);
  stop.abort();
  const report = await done;
  assert.deepEqual(
    [report.loaded, report.aborted],
    [['farm'], ['faces', 'pony']],
  );
  media.finishDecodes();
  await settle();
  assert.deepEqual(
    media.bitmaps.map((bitmap) => bitmap.open),
    [false, false],
  );
  assert.equal(loader.cpuBytes, 48);
});

void test('aborting a load while it pauses before a retry ends the retries, so a 404 is not requested again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const media = servedMedia().route('/art/pony.webp', 404);
  const loader = loaderOver(media);
  const stop = new AbortController();
  const done = loader.load('farm', { owner: {}, signal: stop.signal });
  await settle();
  stop.abort();
  assert.deepEqual((await done).aborted, ['pony']);
  t.mock.timers.tick(5000);
  await settle();
  assert.equal(media.requested('/art/pony.webp'), 1);
});

void test('a load that starts in the same tick as release(owner) of a running load of its group requests each entry again and resolves loaded', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const [first, second] = [{}, {}];
  media.holdRequests();
  const dropped = loader.load('farm', { owner: first, signal: live() });
  await settle();
  loader.release(first);
  const next = loader.load('farm', { owner: second, signal: live() });
  media.answerRequests();
  assert.equal((await dropped).outcome, 'aborted');
  assert.deepEqual(await next, {
    group: 'farm',
    outcome: 'loaded',
    loaded: ['faces', 'pony', 'farm'],
    failed: [],
    aborted: [],
  });
  assert.deepEqual(
    FARM_URLS.map((url) => media.requested(url)),
    [2, 2, 2],
  );
  assert.equal(loader.cpuBytes, FARM_CPU_BYTES);
});

void test('a load that starts right after another load of its group was aborted, in the same tick or one microtask later, requests each entry again and resolves loaded', async () => {
  for (const gap of [() => undefined, () => Promise.resolve()]) {
    const media = servedMedia();
    const loader = loaderOver(media);
    const stop = new AbortController();
    media.holdRequests();
    const dropped = loader.load('farm', { owner: {}, signal: stop.signal });
    await settle();
    stop.abort();
    await gap();
    const next = loader.load('farm', { owner: {}, signal: live() });
    media.answerRequests();
    assert.equal((await dropped).outcome, 'aborted');
    assert.deepEqual((await next).loaded, ['faces', 'pony', 'farm']);
    assert.deepEqual(
      FARM_URLS.map((url) => media.requested(url)),
      [2, 2, 2],
    );
  }
});

void test('a font whose face is still loading when its load aborts is not registered, so the next load requests it again and registers it once', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const stop = new AbortController();
  media.holdDecodes();
  const dropped = loader.load('boot', { owner: {}, signal: stop.signal });
  await settle();
  assert.equal(media.heldDecodes, 2);
  stop.abort();
  assert.deepEqual((await dropped).aborted, ['bold', 'faces']);
  media.finishDecodes();
  await settle();
  assert.deepEqual(media.faces, []);
  const again = await loader.load('boot', { owner: {}, signal: live() });
  assert.equal(again.outcome, 'loaded');
  assert.equal(media.requested('/fonts/bold.woff2'), 2);
  assert.deepEqual(media.faces, [
    { family: 'Nunito', weight: '700', bytes: 16 },
  ]);
});
