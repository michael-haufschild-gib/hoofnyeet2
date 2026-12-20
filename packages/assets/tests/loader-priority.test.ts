import assert from 'node:assert/strict';
import test from 'node:test';
import { LOAD_POLICY } from '../src/index.ts';
import {
  fakePicture,
  live,
  loaderOver,
  servedMedia,
  settle,
} from './support/fixture.ts';

const FIRST = ['/fonts/bold.woff2', '/arcade/faces.webp'];
const FARM = ['/arcade/faces.webp', '/art/pony.webp', '/audio/farm.mp3'];
const POSTER = '/posters/live.webp';

void test('urgent files and a shared catalog entry move ahead of normal and speculative work in the same six places', async (t) => {
  const media = servedMedia().route(POSTER, fakePicture(37, 21));
  const loader = loaderOver(media);
  t.after(() => media.answerRequests());
  media.holdRequests();
  const crowd = loader.load('crowd', {
    owner: {},
    signal: live(),
    priority: 'prefetch',
  });
  await settle();
  assert.equal(media.heldRequests, LOAD_POLICY.parallel);
  const farm = loader.load('farm', { owner: {}, signal: live() });
  const urgent = loader.load('boot', {
    owner: {},
    signal: live(),
    priority: 'urgent',
  });
  const poster = loader.loadFile(POSTER, 'image', {
    owner: {},
    signal: live(),
    priority: 'urgent',
  });
  await settle();
  assert.equal(media.requests.length, 6);
  media.answerRequests();
  media.holdRequests();
  await settle();
  assert.equal(media.heldRequests, 6);
  assert.deepEqual(media.requests.slice(6), [
    ...FIRST,
    POSTER,
    ...FARM.slice(1),
    '/arcade/fan-6.webp',
  ]);
  media.answerRequests();
  const reports = await Promise.all([crowd, farm, urgent, poster]);
  assert.deepEqual(
    reports.map((r) => r.outcome),
    ['loaded', 'loaded', 'loaded', 'loaded'],
  );
  assert.equal(media.requested('/arcade/faces.webp'), 1);
  assert.equal(media.bitmaps.length, 13);
});

void test('withdrawing an urgent waiter lets normal work pass the queued reservation without decoding or duplicating it', async () => {
  const media = servedMedia().route(POSTER, fakePicture(37, 21));
  const loader = loaderOver(media);
  media.holdRequests();
  const crowd = loader.load('crowd', {
    owner: {},
    signal: live(),
    priority: 'prefetch',
  });
  const title = {};
  const reserve = loader.loadFile(POSTER, 'image', {
    owner: title,
    signal: live(),
    images: 'encoded',
    priority: 'prefetch',
  });
  const play = {};
  const joined = loader.loadFile(POSTER, 'image', {
    owner: play,
    signal: live(),
    priority: 'urgent',
  });
  const farm = loader.load('farm', { owner: {}, signal: live() });
  loader.release(play);
  assert.equal((await joined).outcome, 'aborted');
  media.answerRequests();
  const reports = await Promise.all([crowd, farm, reserve]);
  assert.deepEqual(
    reports.map((r) => r.outcome),
    ['loaded', 'loaded', 'loaded'],
  );
  assert.deepEqual(media.requests.slice(6, 9), FARM);
  assert.equal(media.requests.at(-1), POSTER);
  assert.equal(loader.bitmap(POSTER), null);
  assert.equal(loader.encoded(POSTER)?.length, 8);
  loader.release(title);
  assert.equal(loader.encoded(POSTER), null);
});

void test('a timed retry regains its urgent place after backoff while six downloads keep their own slots', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const media = servedMedia().route(POSTER, 404, fakePicture(37, 21));
  const loader = loaderOver(media);
  const poster = loader.loadFile(POSTER, 'image', {
    owner: {},
    signal: live(),
    priority: 'urgent',
  });
  await settle();
  assert.deepEqual(media.requests, [POSTER]);
  media.holdRequests();
  const crowd = loader.load('crowd', { owner: {}, signal: live() });
  await settle();
  t.mock.timers.tick(500);
  await settle();
  assert.equal(media.requested(POSTER), 1);
  assert.equal(media.heldRequests, 6);
  media.answerRequests();
  const reports = await Promise.all([poster, crowd]);
  assert.deepEqual(
    reports.map((r) => r.outcome),
    ['loaded', 'loaded'],
  );
  assert.equal(media.requests[7], POSTER);
  assert.equal(loader.bitmap(POSTER)?.width, 37);
  assert.equal(media.requested(POSTER), 2);
});

void test('Play joins a compressed download and decodes its bitmap ahead of new normal requests without fetching twice', async (t) => {
  const media = servedMedia().route(POSTER, fakePicture(37, 21));
  const loader = loaderOver(media);
  t.after(() => {
    media.finishDecodes();
    media.answerRequests();
  });
  media.holdRequests();
  media.holdDecodes();
  const title = {};
  const play = {};
  const reserve = loader.loadFile(POSTER, 'image', {
    owner: title,
    signal: live(),
    images: 'encoded',
    priority: 'prefetch',
  });
  const crowd = loader.load('crowd', { owner: {}, signal: live() });
  const boot = loader.load('boot', { owner: {}, signal: live() });
  const join = loader.loadFile(POSTER, 'image', {
    owner: play,
    signal: live(),
    priority: 'urgent',
  });
  await settle();
  assert.equal(media.heldRequests, LOAD_POLICY.parallel);
  media.answerRequests();
  media.holdRequests();
  await settle();
  assert.equal(media.heldDecodes, 5);
  assert.equal(media.heldRequests, 1);
  media.finishDecodes();
  await settle();
  assert.equal(media.heldRequests, LOAD_POLICY.parallel);
  assert.equal(loader.bitmap(POSTER)?.width, 37);
  assert.equal(media.requested(POSTER), 1);
  loader.release(title);
  assert.equal(loader.bitmap(POSTER)?.height, 21);
  media.answerRequests();
  const reports = await Promise.all([reserve, join, crowd, boot]);
  assert.deepEqual(
    reports.map((r) => r.outcome),
    ['loaded', 'loaded', 'loaded', 'loaded'],
  );
  loader.release(play);
  assert.equal(loader.encoded(POSTER), null);
});
