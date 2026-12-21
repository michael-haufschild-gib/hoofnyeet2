import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite, TexturePool } from 'pixi.js';
import { DEVICE_BUDGETS } from '../../core/src/index.ts';
import { AssetLoader, type MediaPath } from '../../assets/src/index.ts';
import { FakeMedia, fakePicture } from '../../testkit/src/index.ts';
import { catalog } from './support/gl.ts';
import { bitmapTexture } from '../src/index.ts';
import {
  advance,
  filePicture,
  flush,
  mockTimers,
  openHost,
  openPhoneHost,
  outage,
  type Rig,
} from './support/host.ts';

const MB = 1024 * 1024;

function park(width: number, height: number, resolution = 1) {
  const texture = TexturePool.getOptimalTexture({ width, height, resolution });
  TexturePool.returnTexture(texture);
  return texture;
}

function crossing(rig: Rig, url: MediaPath, w = 1024, h = 512) {
  return filePicture(rig, url, w, h, (...args) =>
    rig.host.uploads.stageOpening(...args, 'crossfade'),
  );
}

void test('a tall phone defers a travel sheet until the departing cast releases room for the redrawn sky', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  host.resize({ width: 430, height: 932, dpr: 3 });
  budget.hold('cast', 'gpu', 150 * MB);
  budget.hold('copies', 'imageCopies', 23 * MB);
  park(512, 512);
  park(512, 1024);
  const sky = park(430, 561, 2);
  const sheet = await crossing(rig, '/cast.webp');
  // A download can span idle host frames with the stage still covered.
  host.render();
  host.render();
  const extra = await crossing(rig, '/guest.webp', 512, 512);
  assert.equal(sky.destroyed, true);
  park(430, 561, 2);
  assert.deepEqual(host.fit().over, []);
  assert.equal(budget.used('gpu'), 153 * MB + 860 * 1864 * 4);
  assert.deepEqual([sheet.bitmap.width, extra.bitmap.width], [1024, 512]);
  extra.release();
  budget.release('cast');
  host.uploads.stageBackdrop(sheet.texture, 'prop');
  host.render();
  assert.equal(sheet.bitmap.width, 0);
  assert.equal(sheet.media.requests.length, 1);
  sheet.release();
});

void test('spare uploads under copy pressure leave the next large backdrop room to bind through travel', async (t) => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, imageCopies: 2 * MB },
  });
  const { host, budget } = rig;
  t.after(() => host.dispose());
  host.resize({ width: 834, height: 1194, dpr: 2 });
  const full = park(834, 721, 2);
  const base = 154 * MB - 1668 * 2048 * 4;
  budget.hold('cast', 'gpu', base);
  const sky = await crossing(rig, '/sky.webp', 1536, 1024);
  const page = await filePicture(rig, '/cast.webp', 1024, 512);
  assert.equal(full.destroyed, true);
  park(834, 721, 2);
  host.render();
  host.render();
  const view = host.stage.addChild(new Sprite(sky.texture));
  host.invalidate();
  host.render();
  assert.deepEqual([page.bitmap.width, sky.bitmap.width], [1024, 0]);
  assert.equal(budget.used('gpu'), 160 * MB);
  budget.release('cast');
  host.render();
  assert.equal(page.bitmap.width, 0);
  assert.deepEqual(host.fit().over, []);
  view.destroy();
  page.release();
  sky.release();
});

void test('a demolition first draw fits beside the last travel frame without spending the next sky twice', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  host.resize({ width: 390, height: 844, dpr: 2 });
  budget.hold('cast', 'gpu', 148 * MB);
  budget.hold('copies', 'imageCopies', 23 * MB);
  park(390, 540, 2);
  const sky = await crossing(rig, '/sky.webp', 1536, 1024);
  park(390, 540, 2);
  const scrap = await filePicture(rig, '/scrap.webp', 864, 576);
  const prop = host.stage.addChild(new Sprite(scrap.texture));
  host.invalidate();
  host.render();
  assert.deepEqual(host.fit().over, []);
  assert.deepEqual([sky.bitmap.width, scrap.bitmap.width], [1536, 0]);
  assert.equal(budget.used('gpu'), 148 * MB + 780 * 1688 * 4 + 864 * 576 * 4);
  prop.destroy();
  scrap.release();
  sky.release();
});

void test('spare copies resume after the old cast leaves even if a covered screen never redraws', async (t) => {
  const caps = { ...DEVICE_BUDGETS.mobile, imageCopies: MB };
  const rig = await openHost({ cpuCopy: 'encoded', caps });
  const { host, budget } = rig;
  t.after(() => host.dispose());
  budget.hold('cast', 'gpu', 155 * MB);
  park(1536, 1536);
  const file = await crossing(rig, '/idle.webp');
  host.render();
  assert.equal(file.bitmap.width, 1024);
  budget.release('cast');
  host.render();
  assert.equal(file.bitmap.width, 0);
  file.release();
});

void test('a tablet keeps room for its full returning backdrop even when restore copies are cheap', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  host.resize({ width: 834, height: 1194, dpr: 2 });
  budget.hold('cast', 'gpu', 143 * MB);
  const old = park(834, 721, 2);
  const sheet = await crossing(rig, '/trip.webp', 1536, 1024);
  assert.equal(old.destroyed, true);
  park(834, 721, 2);
  assert.deepEqual(host.fit().over, []);
  assert.equal(sheet.bitmap.width, 1536);
  assert.equal(budget.used('gpu'), 143 * MB + 1668 * 2048 * 4);
  sheet.release();
});

void test('a lost phone holds fresh decodes while it restores uploaded files and stages bitmaps from the title', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  const old = '/art/old.webp';
  const next = '/art/next.webp';
  const media = Object.assign(new FakeMedia(), {
    beforeBitmap: host.uploads.beforeBitmap,
  });
  media.route(old, fakePicture(512, 512)).route(next, fakePicture(64, 64));
  const files = new AssetLoader(catalog, media);
  const owner = {};
  const signal = new AbortController().signal;
  await files.loadFile(old, 'image', { owner, signal });
  const bitmap = files.bitmap(old);
  assert.ok(bitmap !== null && bitmap.width === 512);
  const texture = bitmapTexture(bitmap, old);
  host.uploads.stageOpening(texture, old, files);
  assert.equal(files.bitmap(old), null);
  mockTimers(t);
  const gl = rig.gl();
  // Chromium reports the loss before it delivers the event. A warm request
  // can otherwise reach decode in the same task.
  gl.lost = true;
  const waiting = files.loadFile(next, 'image', { owner, signal });
  await flush();
  assert.equal(host.state, 'ready');
  assert.deepEqual(media.requests, [old]);
  gl.canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  await advance(t);
  const preview = await filePicture(
    rig,
    '/art/title.webp',
    512,
    512,
    host.uploads.stageOpening,
  );
  const retired = await filePicture(
    rig,
    '/art/gone.webp',
    64,
    64,
    host.uploads.stageOpening,
  );
  retired.release();
  assert.equal(preview.bitmap.width, 512);
  assert.equal(media.bitmaps.length, 1);
  assert.equal(budget.used('imageCopies'), MB + 16);
  gl.restore();
  await advance(t);
  assert.equal(host.state, 'ready');
  assert.equal((await waiting).outcome, 'loaded');
  assert.deepEqual(media.requests, [old, next]);
  assert.equal(media.bitmaps.length, 3);
  assert.equal(preview.bitmap.width, 0);
  assert.equal(files.bitmap(next)?.width, 64);
  assert.equal(budget.used('gpu'), 2 * MB);
  assert.equal(budget.used('imageCopies'), 16);
  texture.destroy(true);
  preview.release();
  files.release(owner);
  assert.deepEqual([budget.used('gpu'), budget.used('imageCopies')], [0, 0]);
});

void test('disposing a lost phone releases the opening wait without attempting an upload', async (t) => {
  const { host, gl } = await openHost({ cpuCopy: 'encoded' });
  mockTimers(t);
  gl().lose();
  const waiting = host.uploads.beforeBitmap?.();
  assert.ok(waiting instanceof Promise);
  host.dispose();
  await assert.rejects(waiting, /disposed/);
});

void test('a phone binds a title picture which arrived during owner restore before the first draw', async (t) => {
  const rig = await openHost({ cpuCopy: 'encoded' });
  const { host } = rig;
  t.after(() => host.dispose());
  mockTimers(t);
  const late: Awaited<ReturnType<typeof filePicture>>[] = [];
  host.scope('game').own({
    label: 'already decoded',
    bytes: () => 0,
    async restore() {
      late.push(
        await filePicture(
          rig,
          '/art/guest.webp',
          512,
          512,
          host.uploads.stageOpening,
        ),
      );
    },
    dispose() {
      for (const page of late) page.release();
    },
  });
  await outage(t, rig);
  assert.equal(host.state, 'ready');
  assert.equal(late.length, 1);
  assert.equal(late[0]?.bitmap.width, 0);
});

void test('a second phone restore uploads the interrupted painting before opening the other one', async (t) => {
  const rig = await openHost({ cpuCopy: 'encoded' });
  const { host } = rig;
  const first = await filePicture(
    rig,
    '/old.webp',
    1368,
    912,
    host.uploads.stageOpening,
  );
  const next = await filePicture(
    rig,
    '/new.webp',
    1368,
    912,
    host.uploads.stageOpening,
  );
  t.after(() => {
    first.release();
    next.release();
    host.dispose();
  });
  mockTimers(t);
  next.media.holdDecodes();
  await outage(t, rig);
  assert.equal(host.state, 'restoring');
  const gl = rig.gl();
  gl.lose();
  next.media.finishDecodes();
  await flush();
  assert.equal(next.files.bitmap('/new.webp')?.width, 1368);
  const held = () => first.files.cpuBytes + next.files.cpuBytes;
  assert.equal(held(), 16 + 1368 * 912 * 4);
  first.media.holdDecodes();
  gl.restore();
  await advance(t);
  assert.equal(host.state, 'restoring');
  assert.equal(held(), 16);
  first.media.finishDecodes();
  await flush();
  assert.equal(host.state, 'ready');
  assert.equal(held(), 16);
  assert.deepEqual(
    [first.media.bitmaps.length, next.media.bitmaps.length],
    [3, 2],
  );
});

void test('a waiting restore shares its decode through a second loss and releases it on departure', async (t) => {
  const rig = await openHost({ cpuCopy: 'encoded' });
  const { host } = rig;
  t.after(() => host.dispose());
  await host.uploads.group('title', { loader: true });
  const next = await filePicture(
    rig,
    '/late.webp',
    512,
    512,
    host.uploads.stageOpening,
  );
  mockTimers(t);
  next.media.holdDecodes();
  await outage(t, rig);
  await outage(t, rig);
  assert.equal(host.state, 'restoring');
  assert.deepEqual(rig.pictures.redecoded, ['faces']);
  next.release();
  next.media.finishDecodes();
  await flush();
  assert.equal(host.state, 'ready');
  assert.equal(next.files.cpuBytes, 0);
  assert.deepEqual(
    next.media.bitmaps.map((b) => b.open),
    [false, false],
  );
  assert.deepEqual(rig.pictures.redecoded, ['faces', 'faces']);
  host.uploads.evict('title');
  await outage(t, rig);
  assert.equal(host.state, 'ready');
  assert.equal(rig.budget.used('imageCopies'), 0);
});

void test('late phone props close as they arrive, respect the cast reserve and survive loss without another transfer', async (t) => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, gpu: 34 * MB },
  });
  const { host, budget } = rig;
  t.after(() => host.dispose());
  const stage: typeof host.trackPicture = (picture, url, files) =>
    host.uploads.stageOpening(picture, url, files, 'prop');
  const first = await filePicture(rig, '/first.webp', 512, 512, stage);
  const big = await filePicture(rig, '/big.webp', 1024, 512, stage);
  assert.deepEqual([first.bitmap.width, big.bitmap.width], [0, 1024]);
  mockTimers(t);
  const gl = rig.gl();
  gl.lose();
  const last = await filePicture(rig, '/last.webp', 512, 512, stage);
  gl.restore();
  await advance(t);
  await host.warm();
  assert.deepEqual([last.bitmap.width, big.bitmap.width], [0, 1024]);
  assert.equal(budget.used('gpu'), 2 * MB);
  const cards = [first, big, last];
  assert.deepEqual(
    cards.map((c) => c.media.bitmaps.length),
    [2, 1, 1],
  );
  assert.deepEqual(
    cards.map((c) => c.media.requests.length),
    [1, 1, 1],
  );
  host.uploads.stageBackdrop(big.texture, 'prop');
  host.render();
  assert.equal(big.bitmap.width, 0);
  for (const card of cards) card.release();
  assert.deepEqual([budget.used('gpu'), budget.used('imageCopies')], [0, 0]);
});
