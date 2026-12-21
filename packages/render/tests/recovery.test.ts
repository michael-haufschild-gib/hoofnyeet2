import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite, Texture, TexturePool } from 'pixi.js';
import { definePass } from '../src/index.ts';
import { pooledBytes } from '../src/meter.ts';
import {
  advance,
  filePicture,
  mockTimers,
  openHost,
  openPhoneHost,
  outage,
} from './support/host.ts';

void test('a restore brings back pictures first, then GpuOwners, then render targets', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  const { host } = rig;
  await host.uploads.group('title', { loader: true });
  const order: string[] = [];
  host
    .scope('level')
    .target({ w: 4, h: 4, label: 'trail', redraw: () => order.push('target') });
  host.scope('run').own({
    label: 'glow',
    bytes: () => 0,
    restore: () => {
      order.push('owner');
    },
    dispose: () => undefined,
  });
  rig.gl().afterUpload = () => order.push('picture');
  order.length = 0;
  await outage(t, rig);
  assert.deepEqual(rig.events, ['lost', 'restored']);
  assert.deepEqual(order, ['picture', 'owner', 'target']);
  host.dispose();
});

void test('a recreate empties the texture pool, whose textures belonged to the old renderer', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  let throws = 1;
  rig.host.scope('page').own({
    label: 'brittle',
    bytes: () => 0,
    restore: () => {
      if ((throws -= 1) >= 0) throw new Error('brittle broke');
    },
    dispose: () => undefined,
  });
  TexturePool.returnTexture(
    TexturePool.getOptimalTexture({ width: 32, height: 32 }),
  );
  assert.equal(pooledBytes(), 32 * 32 * 4);
  await outage(t, rig);
  assert.deepEqual([rig.events, pooledBytes()], [['lost', 'recreated'], 0]);
  rig.host.dispose();
});

void test('a recreated tablet keeps its sharp scene and closes a crossing decode before both backdrops bind', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  const mb = 1024 * 1024;
  host.resize({ width: 1600, height: 1024, dpr: 2 });
  const level = host.scope('level');
  const actor = host.stage.addChild(new Sprite(Texture.WHITE));
  actor.setSize(400, 500);
  const pass = definePass({
    id: 'travel',
    essential: true,
    uniforms: {},
    glsl: 'void main() { finalColor = texture(uTexture, vTextureCoord); }',
    mode: () => 'full',
  });
  actor.filters = host.passes.use(pass, level).filter;
  level.own({
    label: 'coat bake',
    bytes: () => 0,
    restore() {
      // Offscreen sizes used once alongside the pass's 16 px compile probe.
      for (const [width, height] of [
        [64, 64],
        [64, 128],
        [256, 64],
        [512, 512],
        [256, 512],
        [256, 256],
      ] as const)
        TexturePool.returnTexture(
          TexturePool.getOptimalTexture({ width, height }),
        );
    },
    dispose() {},
  });
  host.render();
  mockTimers(t);
  rig.gl().lose();
  const cross: typeof host.trackPicture = (...args) =>
    host.uploads.stageOpening(...args, 'crossfade');
  const venue = await filePicture(rig, '/new.webp', 1368, 912, cross);
  budget.hold('cast', 'gpu', 137 * mb - 1368 * 912 * 4);
  await advance(t, 3000);
  assert.deepEqual(
    [rig.events, venue.bitmap.width],
    [['lost', 'recreated'], 0],
  );
  budget.hold('waiting', 'imageCopies', 19.5 * mb);
  const near = await filePicture(rig, '/near.webp', 1536, 1024);
  const far = await filePicture(rig, '/far.webp', 1536, 1024);
  const page = await filePicture(rig, '/incoming.webp', 512, 512, cross);
  assert.deepEqual(
    [page.bitmap.width, budget.used('imageCopies')],
    [0, 31.5 * mb + 32],
  );
  assert.equal(pooledBytes(), 1600 * 1536 * 4);
  const layers = [venue, near, far, page];
  for (const file of layers) host.stage.addChild(new Sprite(file.texture));
  host.invalidate();
  host.render();
  assert.deepEqual(
    layers.map((file) => file.bitmap.width),
    [0, 0, 0, 0],
  );
  assert.equal(budget.used('gpu'), 150 * mb + 1600 * 1536 * 4);
  assert.deepEqual(host.fit().over, []);
  assert.equal(host.quality.get(), 0);
  for (const child of host.stage.removeChildren()) child.destroy();
  for (const file of layers) file.release();
});

void test('a host that fails rejects the play uploads still queued, with the failure', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  rig.host.scope('page').own({
    label: 'doomed',
    bytes: () => 0,
    restore: () => {
      throw new Error('doomed broke');
    },
    dispose: () => undefined,
  });
  const queued = assert.rejects(
    rig.host.uploads.group('stands', { loader: false }),
    /the render host failed: doomed broke/,
  );
  await outage(t, rig);
  assert.deepEqual(rig.events, ['lost', 'failed']);
  await queued;
  rig.host.dispose();
});

void test('dispose() with groups resident frees their pictures and makes no placeholder textures on the way out', async () => {
  const { host } = await openHost();
  await host.uploads.group('farm', { loader: true });
  const faces = host.scope('level').texture('faces');
  const before = new Texture().uid;
  host.dispose();
  const after = new Texture().uid;
  assert.deepEqual([after - before, faces.destroyed], [1, true]);
});
