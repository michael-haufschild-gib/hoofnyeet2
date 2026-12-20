import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite, TexturePool } from 'pixi.js';
import { DEVICE_BUDGETS } from '../../core/src/index.ts';
import { reclaimLargeTargets } from '../src/index.ts';
import { pooledBytes, resolutionAt } from '../src/meter.ts';
import {
  filePicture,
  mockTimers,
  openHost,
  openPhoneHost,
  outage,
  type Rig,
} from './support/host.ts';

const MB = 1024 * 1024;
const FACES = 576 * 384 * 4;

void test("pooledBytes meters a 100x60 texture returned to Pixi's TexturePool at its 128x64 bucket size, 32768 bytes, and 0 again after clear()", () => {
  TexturePool.clear(true);
  const texture = TexturePool.getOptimalTexture({ width: 100, height: 60 });
  assert.equal(pooledBytes(), 0);
  TexturePool.returnTexture(texture);
  assert.equal(pooledBytes(), 128 * 64 * 4);
  TexturePool.clear(true);
  assert.equal(pooledBytes(), 0);
});

void test('tiers 1, 2 and 3 draw at 0.85x, 0.7x and 1 CSS px of min(dpr, maxDpr), never under 1 CSS px or the screen when it is lower', () => {
  assert.deepEqual(
    ([0, 1, 2, 3] as const).map((tier) => resolutionAt(tier, 3, 2)),
    [2, 1.7, 1.4, 1],
  );
  assert.deepEqual([resolutionAt(1, 1, 2), resolutionAt(2, 1.25, 2)], [1, 1]);
  assert.deepEqual(
    [resolutionAt(0, 0.75, 2), resolutionAt(3, 0.75, 2)],
    [0.75, 0.75],
  );
});

void test('fit() meters each scope and the texture pool on the gpu line, and a level ending releases its line and clears the pool', async () => {
  const { host, budget } = await openHost();
  host.scope('run').own({
    label: 'glow',
    bytes: () => 1000,
    restore: () => undefined,
    dispose: () => undefined,
  });
  host
    .scope('level')
    .target({ w: 10, h: 10, label: 'trail', redraw: () => undefined });
  TexturePool.returnTexture(
    TexturePool.getOptimalTexture({ width: 64, height: 64 }),
  );
  host.fit();
  assert.equal(budget.used('gpu'), 1000 + 400 + 64 * 64 * 4);
  host.scope('level').dispose();
  assert.equal(pooledBytes(), 0);
  host.fit();
  assert.equal(budget.used('gpu'), 1000);
  host.dispose();
  assert.equal(budget.used('gpu'), 0);
});

void test('fit() over the gpu cap evicts idle level groups, oldest first, back to placeholders, and returns the plan for the caller to free the rest', async () => {
  const { host, budget } = await openHost({
    caps: { ...DEVICE_BUDGETS.mobile, gpu: 3 * MB },
  });
  await host.uploads.group('stands', { loader: true });
  budget.use(['stands'], 1);
  await host.uploads.group('title', { loader: true });
  budget.use(['title'], 2);
  const plan = host.fit();
  assert.deepEqual([plan.evict, plan.dropTier], [['stands'], false]);
  assert.deepEqual(
    [
      host.uploads.resident('stands'),
      host.uploads.resident('title'),
      budget.used('gpu'),
    ],
    [false, true, FACES],
  );
  assert.equal(host.quality.get(), 0);
  host.dispose();
});

void test('fit() still over the gpu cap with nothing to evict drops one tier: the pool is cleared and the buffer drawn at 0.85x', async () => {
  const { host } = await openHost({
    caps: { ...DEVICE_BUDGETS.mobile, gpu: MB },
  });
  await host.uploads.group('title', { loader: true });
  host.scope('level').own({
    label: 'heavy',
    bytes: () => 2 * MB,
    restore: () => undefined,
    dispose: () => undefined,
  });
  TexturePool.returnTexture(
    TexturePool.getOptimalTexture({ width: 32, height: 32 }),
  );
  const tiers: number[] = [];
  host.quality.subscribe((tier) => tiers.push(tier));
  const plan = host.fit();
  assert.deepEqual([plan.evict, plan.over, plan.dropTier], [[], ['gpu'], true]);
  assert.deepEqual(
    [tiers, host.renderer.resolution, pooledBytes()],
    [[1], 1.7, 0],
  );
  host.fit();
  host.fit();
  host.fit();
  assert.deepEqual([tiers, host.renderer.resolution], [[1, 2, 3], 1]);
  host.dispose();
});

void test('resize() sizes the drawing buffer in CSS px at min(dpr, maxDpr) and clears the texture pool', async () => {
  const { host } = await openHost();
  TexturePool.returnTexture(
    TexturePool.getOptimalTexture({ width: 32, height: 32 }),
  );
  host.resize({ width: 400.4, height: 300, dpr: 1.5 });
  assert.deepEqual(
    [
      host.renderer.width,
      host.renderer.height,
      host.renderer.resolution,
      host.canvas.width,
    ],
    [400, 300, 1.5, 600],
  );
  assert.equal(pooledBytes(), 0);
  host.dispose();
});

void test('desktop loose pictures bill one bitmap each and GPU bytes only from first bind to collection, including after a lost context', async (t) => {
  const rig = await openHost();
  const { host, budget } = rig;
  const url = '/unicorn.webp';
  const file = await filePicture(rig, url, 40, 30);
  const { texture, files, bitmap, media } = file;
  host.trackPicture(texture, url, files);
  const memory = () => [budget.used('imageCopies'), budget.used('gpu')];
  const bytes = 40 * 30 * 4;
  assert.deepEqual(memory(), [bytes, 0]);
  const sprite = host.stage.addChild(new Sprite(texture));
  host.render();
  texture.source.update();
  assert.deepEqual(memory(), [bytes, bytes]);
  texture.source.unload();
  assert.deepEqual(memory(), [bytes, 0]);
  host.invalidate();
  host.render();
  assert.deepEqual(memory(), [bytes, bytes]);
  sprite.visible = false;
  mockTimers(t);
  await outage(t, rig);
  assert.deepEqual(
    [rig.events, memory()],
    [
      ['lost', 'restored'],
      [bytes, 0],
    ],
  );
  sprite.visible = true;
  host.invalidate();
  host.render();
  assert.deepEqual(memory(), [bytes, bytes]);
  assert.equal(media.bitmaps.length, 1);
  sprite.destroy();
  file.release();
  assert.deepEqual(memory(), [0, 0]);
  assert.equal(bitmap.width, 0);
  host.dispose();
});

void test('a transition admits one loose phone backdrop only if both stages fit and reuses its upload after the fade', async () => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, gpu: 14 * MB },
  });
  const { host, budget } = rig;
  const sky = await filePicture(rig, '/next.webp', 1536, 1024);
  const later = await filePicture(rig, '/later.webp', 1368, 912);
  const level = host.scope('level');
  level.target({ w: 1024, h: 768, label: 'track', redraw: () => undefined });
  host.uploads.stageBackdrop(sky.texture);
  host.render();
  level.dispose();
  host.render();
  assert.equal(sky.bitmap.width, 1536);
  const wide = await filePicture(rig, '/panorama.webp', 2048, 1024);
  host.uploads.stageBackdrop(wide.texture);
  host.render();
  assert.equal(wide.bitmap.width, 2048);
  wide.release();
  const small = host.scope('level');
  small.target({ w: 512, h: 768, label: 'road', redraw: () => undefined });
  host.fit();
  assert.equal(budget.used('gpu'), 1.5 * MB);
  host.uploads.stageBackdrop(later.texture);
  host.uploads.stageBackdrop(sky.texture);
  host.render();
  assert.deepEqual([sky.bitmap.width, later.bitmap.width], [0, 1368]);
  const sprite = host.stage.addChild(new Sprite(sky.texture));
  host.invalidate();
  host.render();
  assert.equal(budget.used('gpu'), 7.5 * MB);
  sprite.destroy();
  later.release();
  sky.release();
  host.dispose();
});

void test('a phone travel loader reclaims a large idle filter pool before the sky upload and leaves a small reusable bucket alone', async () => {
  const rig = await openHost({ cpuCopy: 'encoded' });
  const { host, budget } = rig;
  const stage: typeof host.trackPicture = (picture, url, files) =>
    host.uploads.stageOpening(picture, url, files, 'crossfade');
  TexturePool.returnTexture(
    TexturePool.getOptimalTexture({ width: 1760, height: 1360 }),
  );
  assert.equal(pooledBytes(), 16 * MB);
  const old = await filePicture(
    rig,
    '/start.webp',
    512,
    512,
    host.uploads.stageOpening,
  );
  assert.equal(pooledBytes(), 16 * MB);
  const sky = await filePicture(rig, '/tablet.webp', 1536, 1024, stage);
  assert.equal(pooledBytes(), 0);
  assert.equal(budget.used('gpu'), 7 * MB);
  TexturePool.returnTexture(
    TexturePool.getOptimalTexture({ width: 2048, height: 1024 }),
  );
  const sheet = await filePicture(rig, '/berry.webp', 512, 512, stage);
  assert.equal(pooledBytes(), 8 * MB);
  assert.equal(budget.used('gpu'), 16 * MB);
  old.release();
  sky.release();
  sheet.release();
  host.dispose();
});

void test('a between-frame trim keeps the small pool, releases the full idle limit and leaves a borrowed texture alive', (t) => {
  TexturePool.clear(true);
  t.after(() => TexturePool.clear(true));
  const small = TexturePool.getOptimalTexture({ width: 512, height: 1024 });
  const wide = TexturePool.getOptimalTexture({ width: 2048, height: 1024 });
  const active = TexturePool.getOptimalTexture({ width: 1536, height: 1536 });
  TexturePool.returnTexture(small);
  assert.equal(reclaimLargeTargets(), 2 * MB);
  assert.equal(small.destroyed, false);
  TexturePool.returnTexture(wide);
  assert.equal(pooledBytes(), 10 * MB);
  assert.equal(reclaimLargeTargets(), 0);
  assert.equal(pooledBytes(), 0);
  assert.deepEqual(
    [small.destroyed, wide.destroyed, active.destroyed],
    [true, true, false],
  );
  TexturePool.returnTexture(active);
  assert.equal(active.destroyed, true);
});

function standbyCard(rig: Rig) {
  const { host } = rig;
  const reserve: typeof host.trackPicture = (texture, url, files) =>
    host.uploads.stageOpening(texture, url, files, 'standby');
  return filePicture(rig, '/card.webp', 160, 160, reserve);
}

void test('warm gives the first stage its full target allowance before uploading standby images on a phone', async (t) => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, gpu: 34 * MB },
  });
  const { host, budget } = rig;
  const card = await standbyCard(rig);
  const stage = await filePicture(
    rig,
    '/stage.webp',
    1024,
    512,
    host.uploads.stageOpening,
  );
  await host.warm();
  assert.deepEqual(
    [card.bitmap.width, stage.bitmap.width, budget.used('gpu')],
    [160, 0, 2 * MB],
  );
  mockTimers(t);
  await outage(t, rig);
  assert.equal(card.media.bitmaps.length, 1);
  assert.equal(card.bitmap.width, 160);
  const sprite = host.stage.addChild(new Sprite(card.texture));
  host.invalidate();
  host.render();
  assert.deepEqual(
    [card.bitmap.width, budget.used('gpu')],
    [0, 2 * MB + 160 * 160 * 4],
  );
  await outage(t, rig);
  assert.equal(card.media.bitmaps.length, 2);
  sprite.destroy();
  card.release();
  stage.release();
  assert.deepEqual([budget.used('gpu'), budget.used('imageCopies')], [0, 0]);
  host.dispose();
});

void test('warm binds a standby image under the loader when the opening has room to spare', async () => {
  const rig = await openHost({ cpuCopy: 'encoded' });
  const { host, budget } = rig;
  const card = await standbyCard(rig);
  assert.equal(card.bitmap.width, 160);
  await host.warm();
  assert.deepEqual([card.bitmap.width, budget.used('gpu')], [0, 160 * 160 * 4]);
  card.release();
  host.dispose();
});

void test('phone travel retires an idle full-screen pass under pressure and retains the hot buckets and screen size', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  const view = { width: 320, height: 568, resolution: 2 };
  host.resize({ ...view, dpr: 3 });
  const effect = TexturePool.getOptimalTexture(view);
  const hot = { width: 512, height: 1024 };
  const a = TexturePool.getOptimalTexture(hot);
  const b = TexturePool.getOptimalTexture(hot);
  for (const texture of [a, b, effect]) TexturePool.returnTexture(texture);
  const warm = 4 * MB;
  assert.equal(pooledBytes(), warm + 640 * 1136 * 4);
  const stage: typeof host.trackPicture = (picture, url, files) =>
    host.uploads.stageOpening(picture, url, files, 'crossfade');
  const sheep = await filePicture(rig, '/test.webp', 512, 512, stage);
  assert.equal(effect.destroyed, false);
  budget.hold('overlap', 'imageCopies', 24 * MB);
  const sky = await filePicture(rig, '/trip.webp', 512, 512, stage);
  assert.deepEqual(
    [effect.destroyed, pooledBytes(), budget.used('gpu')],
    [true, warm, 6 * MB],
  );
  const again = TexturePool.getOptimalTexture(hot);
  assert.equal(again === b, true);
  const next = TexturePool.getOptimalTexture(view);
  assert.deepEqual(
    [next.source.pixelWidth, next.source.pixelHeight],
    [640, 1136],
  );
  TexturePool.returnTexture(next);
  TexturePool.returnTexture(again);
  sky.release();
  sheep.release();
  budget.release('overlap');
});
