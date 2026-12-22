import assert from 'node:assert/strict';
import test from 'node:test';
import { createBudget, DEVICE_BUDGETS } from '../../core/src/index.ts';
import { AssetLoader, decodableCopy, LOAD_POLICY } from '../src/index.ts';
import {
  catalog,
  fakePicture,
  FARM_BYTES,
  FARM_CPU_BYTES,
  live,
  loaderOver,
  servedMedia,
  settle,
} from './support/fixture.ts';

void test('a shared sound enters the encoded budget only once and stays until the last active owner leaves', async () => {
  const path = '/audio/loose.mp3';
  const media = servedMedia().route(path, new Uint8Array(23));
  const budget = createBudget(DEVICE_BUDGETS.mobile);
  const loader = new AssetLoader(catalog, media, budget);
  const title = {},
    game = {};
  const held = () => [
    budget.used('encodedAudio'),
    loader.cpuBytesOf('audio'),
    budget.used('audio'),
  ];
  media.holdRequests();
  const pending = loader.loadFile(path, 'audio', {
    owner: title,
    signal: live(),
  });
  await settle();
  assert.deepEqual(held(), [0, 0, 0]);
  loader.release(title);
  assert.equal((await pending).outcome, 'aborted');
  media.answerRequests();
  await settle();
  assert.deepEqual(held(), [0, 0, 0]);
  const claim = (owner: object) =>
    loader.loadFile(path, 'audio', { owner, signal: live() });
  await Promise.all([
    claim(title),
    claim(game),
    claim(game),
    loader.load('farm', { owner: game, signal: live() }),
  ]);
  assert.deepEqual(held(), [71, 71, 0]);
  loader.release(game);
  loader.release(game);
  assert.deepEqual(held(), [23, 23, 0]);
  loader.release(title);
  assert.deepEqual(held(), [0, 0, 0]);
  await claim(game);
  assert.deepEqual(held(), [23, 23, 0]);
  loader.release(game);
  assert.deepEqual(held(), [0, 0, 0]);
});

void test('cpuBytes drops by 4 per pixel when the render host closes a bitmap, and redecode makes a new open bitmap from the kept bytes', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  await loader.load('farm', { owner: {}, signal: live() });
  loader.bitmap('faces')?.close();
  assert.equal(loader.bitmap('faces'), null);
  assert.equal(loader.cpuBytes, FARM_CPU_BYTES - 4 * 30 * 20);
  const [first, second] = await Promise.all([
    loader.redecode('faces'),
    loader.redecode('faces'),
  ]);
  assert.equal(first, second);
  assert.deepEqual([first.width, first.height], [30, 20]);
  assert.equal(loader.bitmap('faces'), first);
  assert.equal(media.bitmaps.length, 3);
  assert.equal(loader.cpuBytes, FARM_CPU_BYTES);
  assert.equal(await loader.redecode('faces'), first);
  assert.equal(media.bitmaps.length, 3);
});

void test('redecode of a picture no owner holds, or of a sound, rejects with an [AGENT FIX] that names it', async () => {
  const loader = loaderOver(servedMedia());
  await assert.rejects(
    loader.redecode('pony'),
    /\[AGENT FIX\]: redecode\(pony\) needs the kept bytes/,
  );
  await loader.load('farm', { owner: {}, signal: live() });
  await assert.rejects(loader.redecode('farm'), /redecode\(farm\)/);
});

void test('a redecode that finishes after its picture was released closes the new bitmap and rejects', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const owner = {};
  await loader.load('farm', { owner, signal: live() });
  loader.bitmap('pony')?.close();
  media.holdDecodes();
  const late = loader.redecode('pony');
  loader.release(owner);
  media.finishDecodes();
  await assert.rejects(late, /pony was released while it was decoded again/);
  assert.equal(media.bitmaps.at(-1)?.open, false);
  assert.equal(loader.cpuBytes, 0);
});

void test('release frees only the entries no other owner holds: their bitmaps close, their bytes go, and cpuBytes counts the rest', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const [boot, farm] = [{}, {}];
  await loader.load('boot', { owner: boot, signal: live() });
  await loader.load('farm', { owner: farm, signal: live() });
  loader.release(farm);
  assert.equal(loader.encoded('farm'), null);
  assert.equal(loader.bitmap('pony'), null);
  assert.equal(loader.cpuBytes, 64 + 4 * 30 * 20);
  loader.release(boot);
  await settle();
  assert.equal(loader.cpuBytes, 0);
  assert.deepEqual(
    media.bitmaps.map((bitmap) => bitmap.open),
    [false, false],
  );
});

void test('decodableCopy hands out a buffer of its own, so detaching it, as decodeAudioData does, leaves the loader bytes intact', async () => {
  const loader = loaderOver(servedMedia());
  await loader.load('farm', { owner: {}, signal: live() });
  const bytes = loader.encoded('farm');
  assert.ok(bytes instanceof Uint8Array);
  const copy = decodableCopy(bytes);
  assert.equal(copy.byteLength, 48);
  const moved = structuredClone(copy, { transfer: [copy] });
  assert.deepEqual([copy.byteLength, moved.byteLength], [0, 48]);
  assert.deepEqual(loader.encoded('farm'), FARM_BYTES);
});

function pictureGate() {
  let resume = () => {};
  const ready = new Promise<void>((go) => {
    resume = go;
  });
  const gate = { blocked: false, resume };
  const media = Object.assign(servedMedia(), {
    beforeBitmap: () => (gate.blocked ? ready : undefined),
  });
  return { media, gate };
}

void test('a held bitmap uses a slot until its owner leaves, while reservations and restore decodes remain available', async () => {
  const { media, gate } = pictureGate();
  const loader = loaderOver(media);
  const owner = {};
  await loader.load('farm', { owner, signal: live() });
  loader.bitmap('faces')?.close();
  gate.blocked = true;
  const page = '/art/reserve.webp';
  media.route(page, fakePicture(15, 18));
  await loader.loadFile(page, 'image', {
    owner,
    signal: live(),
    images: 'encoded',
  });
  const pending = loader.loadFile(page, 'image', { owner, signal: live() });
  await settle();
  assert.equal(loader.bitmap(page), null);
  assert.equal((await loader.redecode('faces')).width, 30);
  const crowd = {};
  media.holdRequests();
  gate.blocked = false;
  const full = loader.load('crowd', { owner: crowd, signal: live() });
  await settle();
  assert.equal(media.heldRequests, LOAD_POLICY.parallel - 1);
  gate.blocked = true;
  media.answerRequests();
  await settle();
  assert.equal(media.requests.length, 4 + LOAD_POLICY.parallel - 1);
  assert.equal(media.bitmaps.length, 3);
  loader.release(crowd);
  assert.equal((await full).outcome, 'aborted');
  gate.resume();
  assert.equal((await pending).outcome, 'loaded');
  assert.equal(loader.bitmap(page)?.height, 18);
  assert.equal(media.requested(page), 1);
  assert.equal(media.bitmaps.length, 4);
  loader.release(owner);
  assert.equal(loader.cpuBytes, 0);
});

void test('a rejected picture consumer cancels fresh decodes without retrying intact files or disturbing sound', async () => {
  const media = Object.assign(servedMedia(), {
    beforeBitmap: () => Promise.reject(new Error('Renderer disposed')),
  });
  const loader = loaderOver(media);
  const owner = {};
  const report = await loader.load('farm', { owner, signal: live() });
  assert.equal(report.outcome, 'aborted');
  assert.deepEqual(report.aborted, ['faces', 'pony']);
  assert.deepEqual(report.loaded, ['farm']);
  assert.deepEqual(media.requests, ['/audio/farm.mp3']);
  assert.equal(media.bitmaps.length, 0);
  loader.release(owner);
  assert.equal(loader.cpuBytes, 0);
});

void test('a phone losing its renderer lets current responses finish and pulls no more pictures until they can be used', async () => {
  const { media, gate } = pictureGate();
  const owner = {};
  const loader = loaderOver(media);
  media.holdRequests();
  const loading = loader.load('crowd', { owner, signal: live() });
  await settle();
  gate.blocked = true;
  media.answerRequests();
  await settle();
  assert.equal(media.requests.length, LOAD_POLICY.parallel);
  assert.equal(media.bitmaps.length, 0);
  gate.resume();
  assert.equal((await loading).outcome, 'loaded');
  assert.equal(media.bitmaps.length, 10);
  assert.equal(media.requests.length, 10);
  loader.release(owner);
  assert.equal(loader.cpuBytes, 0);
});

const HAY = '/art/sprites/hay.webp';
function sharedPicture() {
  const media = servedMedia().route(HAY, fakePicture(12, 6, 40));
  return { media, loader: loaderOver(media) };
}

void test('another renderer opening a closed upload shares one fresh bitmap from the same title bytes, while reservations stay encoded', async () => {
  const { loader, media } = sharedPicture();
  const [title, practice, game, extra] = [{}, {}, {}, {}];
  await loader.loadFile(HAY, 'image', { owner: title, signal: live() });
  const before = loader.bitmap(HAY);
  await loader.loadFile(HAY, 'image', {
    owner: practice,
    signal: live(),
    images: 'open',
  });
  assert.equal(loader.bitmap(HAY), before);
  before?.close();
  loader.release(practice);
  await loader.loadFile(HAY, 'image', {
    owner: title,
    signal: live(),
    images: 'encoded',
  });
  assert.equal(loader.cpuBytes, 40);
  media.holdDecodes();
  const open = Promise.all(
    [game, extra].map((owner) =>
      loader.loadFile(HAY, 'image', { owner, signal: live(), images: 'open' }),
    ),
  );
  loader.release(title);
  await settle();
  assert.equal(media.heldDecodes, 1);
  media.finishDecodes();
  assert.deepEqual(
    (await open).map((r) => r.outcome),
    ['loaded', 'loaded'],
  );
  assert.deepEqual(media.requests, [HAY]);
  assert.equal(loader.bitmap(HAY)?.width, 12);
  assert.equal(media.bitmaps.length, 2);
  loader.release(extra);
  assert.equal(loader.cpuBytes, 328);
  loader.release(game);
  assert.equal(loader.cpuBytes, 0);
});

void test('closing a renderer mid-reopen preserves the title reservation and closes the late bitmap before Retry', async () => {
  const { loader, media } = sharedPicture();
  const [title, practice, game] = [{}, {}, {}];
  await loader.loadFile(HAY, 'image', { owner: title, signal: live() });
  loader.bitmap(HAY)?.close();
  media.holdDecodes();
  const opening = loader.loadFile(HAY, 'image', {
    owner: practice,
    signal: live(),
    images: 'open',
  });
  await settle();
  loader.release(practice);
  assert.equal((await opening).outcome, 'aborted');
  media.finishDecodes();
  await settle();
  assert.equal(loader.cpuBytes, 40);
  assert.deepEqual(
    media.bitmaps.map((b) => b.open),
    [false, false],
  );
  const retry = await loader.loadFile(HAY, 'image', {
    owner: game,
    signal: live(),
    images: 'open',
  });
  assert.equal(retry.outcome, 'loaded');
  assert.deepEqual(media.requests, [HAY]);
  assert.equal(loader.bitmap(HAY)?.height, 6);
  loader.release(game);
  loader.release(title);
  assert.equal(loader.cpuBytes, 0);
});

void test('a resident group keeps its closed upload until a second stage needs a new texture, even with a blocked bitmap gate', async () => {
  const { media, gate } = pictureGate();
  const loader = loaderOver(media);
  const [first, next] = [{}, {}];
  await loader.load('boot', { owner: first, signal: live() });
  loader.bitmap('faces')?.close();
  assert.equal(
    (await loader.load('boot', { owner: first, signal: live() })).outcome,
    'loaded',
  );
  assert.equal(media.bitmaps.length, 1);
  gate.blocked = true;
  const pending = loader.load('boot', {
    owner: next,
    signal: live(),
    images: 'open',
  });
  await settle();
  assert.equal(loader.bitmap('faces'), null);
  assert.equal(media.bitmaps.length, 1);
  loader.release(first);
  gate.resume();
  assert.equal((await pending).outcome, 'loaded');
  assert.equal(loader.bitmap('faces')?.width, 30);
  assert.equal(media.requested('/arcade/faces.webp'), 1);
  assert.equal(media.bitmaps.length, 2);
  loader.release(next);
  assert.equal(loader.cpuBytes, 0);
});
