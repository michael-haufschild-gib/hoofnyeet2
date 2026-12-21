import assert from 'node:assert/strict';
import test from 'node:test';
import { FakeLifecycle } from '../../testkit/src/index.ts';
import { LOAD_POLICY, webMedia } from '../src/index.ts';
import {
  FARM_CPU_BYTES,
  live,
  loaderOver,
  servedMedia,
  settle,
} from './support/fixture.ts';

const PONY = '/art/pony.webp';
const HIDDEN_MS = LOAD_POLICY.timeoutMs * 5;

function player() {
  const life = new FakeLifecycle();
  const media = Object.assign(servedMedia(), {
    lifecycle: webMedia(undefined, life).lifecycle,
  });
  return { life, media, loader: loaderOver(media) };
}

void test('an initially hidden player parks all six slots through quick resume and pause, then admits only remaining owners', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { life, loader, media } = player();
  life.emit('hidden');
  const old = {};
  const group = loader.load('crowd', { owner: old, signal: live() });
  const owner = {};
  const joined = loader.load('farm', { owner, signal: live() });
  await settle();
  life.emit('visible');
  life.emit('hidden');
  t.mock.timers.tick(HIDDEN_MS);
  await settle();
  loader.release(old);
  assert.equal((await group).outcome, 'aborted');
  await settle();
  assert.deepEqual(media.requests, []);
  life.emit('restored');
  assert.equal((await joined).outcome, 'loaded');
  assert.equal(media.requests.length, 3);
  assert.equal(loader.cpuBytes, FARM_CPU_BYTES);
  loader.release(owner);
  assert.equal(loader.cpuBytes, 0);
});

void test('several transport interruptions retain one shared load without using its timeout or retry budget', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { life, loader, media } = player();
  media.holdRequests();
  const owner = {};
  const spare = {};
  const done = loader.load('farm', { owner, signal: live() });
  const other = loader.load('farm', { owner: spare, signal: live() });
  for (let n = 1; n <= 4; n++) {
    await settle();
    assert.equal(media.heldRequests, 3);
    life.emit('pagehide');
    await settle();
    assert.equal(media.heldRequests, 0);
    t.mock.timers.tick(HIDDEN_MS);
    await settle();
    assert.equal(media.requested(PONY), n);
    life.emit('visible');
  }
  loader.release(spare);
  assert.equal((await other).outcome, 'aborted');
  media.answerRequests();
  assert.equal((await done).outcome, 'loaded');
  assert.equal(media.requested(PONY), 5);
  assert.equal(media.bitmaps.length, 2);
  loader.release(owner);
  assert.equal(loader.cpuBytes, 0);
});

void test('a suspended streaming body is aborted before the image decoder and resumes with a complete response', async () => {
  const { life, loader, media } = player();
  const original = media.fetch.bind(media);
  let interrupted = 0;
  let first = true;
  media.fetch = async (url, signal) => {
    if (!first) return original(url, signal);
    first = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Uint8Array.of(9));
        signal.addEventListener('abort', () => {
          interrupted++;
          controller.error(signal.reason);
        });
      },
    });
    return new Response(stream);
  };
  const done = loader.loadFile(PONY, 'image', { owner: {}, signal: live() });
  await settle();
  life.emit('hidden');
  await settle();
  assert.equal(interrupted, 1);
  assert.deepEqual(media.requests, []);
  assert.equal(media.bitmaps.length, 0);
  life.emit('visible');
  assert.equal((await done).outcome, 'loaded');
  assert.deepEqual(media.requests, [PONY]);
  assert.equal(loader.bitmap(PONY)?.width, 16);
});

void test('a pause during font and bitmap decoding drops late output and reuses both downloads exactly once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { life, loader, media } = player();
  media.holdDecodes();
  const owner = {};
  const done = loader.load('boot', { owner, signal: live() });
  await settle();
  assert.equal(media.heldDecodes, 2);
  life.emit('hidden');
  media.finishDecodes();
  await settle();
  t.mock.timers.tick(HIDDEN_MS);
  await settle();
  assert.equal(media.faces.length, 0);
  assert.deepEqual(
    media.bitmaps.map((image) => image.open),
    [false],
  );
  life.emit('visible');
  assert.equal((await done).outcome, 'loaded');
  assert.equal(media.requests.length, 2);
  assert.equal(media.faces.length, 1);
  assert.deepEqual(
    media.bitmaps.map((image) => image.open),
    [false, true],
  );
  loader.release(owner);
  assert.equal(media.bitmaps[1]?.open, false);
});

void test('a pause just before decode keeps the body parked and checks renderer availability again after resume', async () => {
  const life = new FakeLifecycle();
  let checks = 0;
  const media = Object.assign(servedMedia(), {
    lifecycle: life,
    beforeBitmap() {
      checks++;
      if (checks === 2) life.emit('hidden');
      return undefined;
    },
  });
  const loader = loaderOver(media);
  const done = loader.loadFile(PONY, 'image', { owner: {}, signal: live() });
  await settle();
  assert.equal(checks, 2);
  assert.equal(media.bitmaps.length, 0);
  life.emit('visible');
  assert.equal((await done).outcome, 'loaded');
  assert.equal(checks, 4);
  assert.deepEqual(media.requests, [PONY]);
  assert.equal(media.bitmaps.length, 1);
});

void test('a hidden reservation waits through activation and its released bitmap consumer never starts decoding', async () => {
  const { life, loader, media } = player();
  const owner = {};
  const opening = {};
  life.emit('hidden');
  const reserve = loader.loadFile(PONY, 'image', {
    owner,
    signal: live(),
    images: 'encoded',
  });
  const next = loader.loadFile(PONY, 'image', {
    owner: opening,
    signal: live(),
  });
  await settle();
  loader.release(opening);
  assert.equal((await next).outcome, 'aborted');
  assert.deepEqual(media.requests, []);
  life.emit('visible');
  assert.equal((await reserve).outcome, 'loaded');
  assert.equal(loader.cpuBytes, 32);
  assert.equal(media.bitmaps.length, 0);
  life.emit('hidden');
  const active = loader.loadFile(PONY, 'image', { owner, signal: live() });
  await settle();
  assert.equal(media.bitmaps.length, 0);
  life.emit('visible');
  assert.equal((await active).outcome, 'loaded');
  assert.deepEqual(media.requests, [PONY]);
  assert.equal(loader.bitmap(PONY)?.height, 8);
});

async function closedPony() {
  const { life, loader, media } = player();
  const owner = {};
  const loaded = await loader.loadFile(PONY, 'image', {
    owner,
    signal: live(),
  });
  assert.equal(loaded.outcome, 'loaded');
  const image = loader.bitmap(PONY);
  if (!image) throw new Error('Expected an open pony bitmap');
  assert.deepEqual([image.width, image.height], [16, 8]);
  image.close();
  return { life, loader, media, owner };
}

void test('hidden restore joins on visibility, while owner release cancels the next restore without a resume', async () => {
  const { life, loader, media, owner } = await closedPony();
  life.emit('hidden');
  const waiting = loader.redecode(PONY);
  assert.equal(loader.redecode(PONY), waiting);
  await settle();
  assert.equal(media.bitmaps.length, 1);
  life.emit('visible');
  const opened = await waiting;
  assert.equal(opened.width, 16);
  opened.close();
  life.emit('hidden');
  const next = loader.redecode(PONY);
  loader.release(owner);
  await assert.rejects(next, { name: 'AbortError' });
  assert.equal(loader.cpuBytes, 0);
  life.emit('visible');
  await settle();
  assert.equal(media.bitmaps.length, 2);
  assert.deepEqual(media.requests, [PONY]);
});

void test('releasing a restore completed while hidden closes the private pixels before any later resume', async () => {
  const { life, loader, media, owner } = await closedPony();
  media.holdDecodes();
  const waiting = loader.redecode(PONY);
  life.emit('hidden');
  media.finishDecodes();
  await settle();
  assert.equal(loader.bitmap(PONY), null);
  loader.release(owner);
  await assert.rejects(waiting, /was released/);
  assert.deepEqual(
    media.bitmaps.map((image) => image.open),
    [false, false],
  );
  assert.equal(loader.cpuBytes, 0);
});

void test('a hidden player can leave before a restore decoder returns and its old pixels cannot replace a new owner', async () => {
  const { life, loader, media, owner } = await closedPony();
  media.holdDecodes();
  const pending = loader.redecode(PONY);
  let reason = '';
  const ended = pending.catch((error: Error) => {
    reason = error.name;
  });
  life.emit('hidden');
  loader.release(owner);
  await settle();
  assert.equal(reason, 'AbortError');
  assert.equal(loader.cpuBytes, 0);
  const replacement = loader.loadFile(PONY, 'image', {
    owner: {},
    signal: live(),
  });
  life.emit('visible');
  await settle();
  media.finishDecodes();
  await ended;
  assert.equal((await replacement).outcome, 'loaded');
  assert.deepEqual(
    media.bitmaps.map((image) => image.open),
    [false, false, true],
  );
});

void test('a real HTTP failure still uses exactly three attempts when its retry delay elapses hidden', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { life, loader, media } = player();
  media.route(PONY, 404);
  const done = loader.loadFile(PONY, 'image', { owner: {}, signal: live() });
  await settle();
  life.emit('hidden');
  t.mock.timers.tick(HIDDEN_MS);
  await settle();
  assert.deepEqual(media.requests, [PONY]);
  life.emit('visible');
  await settle();
  assert.equal(media.requested(PONY), 2);
  t.mock.timers.tick(1500);
  const result = await done;
  assert.equal(result.failed[0]?.attempts, 3);
  assert.equal(result.failed[0]?.reason, 'http');
  assert.equal(media.requested(PONY), 3);
});
