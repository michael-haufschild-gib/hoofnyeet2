import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Sprite, Texture, TexturePool } from 'pixi.js';
import { FakeLifecycle } from '../../testkit/src/index.ts';
import { definePass } from '../src/index.ts';
import { pooledBytes } from '../src/meter.ts';
import {
  advance,
  filePicture,
  flush,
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

void test('a failed phone upload closes the decoded picture even when there is no replacement GPU', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, page } = rig;
  const file = await filePicture(
    rig,
    '/cast.webp',
    512,
    512,
    host.uploads.stageOpening,
  );
  t.after(() => file.release());
  rig.gl().afterUpload = () => {
    page.driver.webgl2 = false;
    throw new Error('upload failed');
  };
  mockTimers(t);
  await outage(t, rig);
  assert.deepEqual(rig.events, ['lost', 'failed']);
  assert.equal(host.failure, 'the new canvas got no WebGL2 context');
  assert.deepEqual(
    file.media.bitmaps.map((bitmap) => bitmap.open),
    [false, false],
  );
  assert.equal(file.files.cpuBytes, 8);
});

void test('a phone losing context inside an upload closes its picture and starts the next decode only on restore', async (t) => {
  const rig = await openPhoneHost(t);
  const { host } = rig;
  const stage = host.uploads.stageOpening;
  const first = await filePicture(rig, '/first.webp', 512, 512, stage);
  const next = await filePicture(rig, '/next.webp', 1368, 912, stage);
  t.after(() => first.release());
  t.after(() => next.release());
  const gl = rig.gl();
  next.media.holdDecodes();
  gl.afterUpload = () => {
    gl.afterUpload = null;
    gl.lose();
  };
  mockTimers(t);
  await outage(t, rig);
  assert.deepEqual([host.state, next.media.heldDecodes], ['lost', 0]);
  assert.equal(first.files.cpuBytes + next.files.cpuBytes, 16);
  gl.restore();
  await advance(t);
  assert.equal(next.media.heldDecodes, 1);
  next.media.finishDecodes();
  await flush();
  assert.equal(host.state, 'ready');
  assert.equal(first.files.cpuBytes + next.files.cpuBytes, 16);
  assert.deepEqual(
    [first.media.bitmaps.length, next.media.bitmaps.length],
    [3, 2],
  );
});

async function openTitle(t: TestContext, lifecycle: FakeLifecycle) {
  const rig = await openHost({ lifecycle, cpuCopy: 'encoded' });
  t.after(() => rig.host.dispose());
  await rig.host.uploads.group('title', { loader: true });
  return rig;
}

void test('a phone lost and restored while hidden rebuilds once on the first visible task', async (t) => {
  const lifecycle = new FakeLifecycle();
  lifecycle.emit('pagehide');
  const rig = await openTitle(t, lifecycle);
  const { host, pictures, events } = rig;
  mockTimers(t);
  const gl = rig.gl();
  gl.lose();
  rig.at(4);
  await advance(t, 4000);
  assert.deepEqual([events, host.failure], [['lost'], null]);
  gl.restore();
  rig.at(8);
  await advance(t, 4000);
  assert.deepEqual([host.state, pictures.redecoded], ['lost', []]);
  lifecycle.emit('visible');
  await flush();
  assert.equal(host.state, 'lost');
  await advance(t);
  assert.deepEqual(events, ['lost', 'restored']);
  assert.deepEqual(pictures.redecoded, ['faces']);
  assert.equal(host.canvas, gl.canvas);
});

void test('a hidden page and a second loss preserve the 1750 ms left on a visible deadline', async (t) => {
  const lifecycle = new FakeLifecycle();
  const rig = await openHost({ lifecycle });
  const { host, events } = rig;
  t.after(() => host.dispose());
  mockTimers(t);
  const gl = rig.gl();
  gl.lose();
  await advance(t, 1250);
  rig.at(1.25);
  gl.restore();
  lifecycle.emit('hidden');
  await advance(t, 6000);
  rig.at(7.25);
  lifecycle.emit('pagehide');
  assert.deepEqual([host.state, events], ['lost', ['lost']]);
  gl.lose();
  lifecycle.emit('restored');
  lifecycle.emit('focus');
  await advance(t, 1749);
  assert.equal(host.state, 'lost');
  rig.at(9);
  await advance(t, 1);
  assert.deepEqual(events, ['lost', 'recreated']);
  assert.match(host.failure ?? '', /within 3 s/);
});

void test('an upload rejected in the background waits for a fresh canvas and costs no visible failure', async (t) => {
  const lifecycle = new FakeLifecycle();
  const rig = await openTitle(t, lifecycle);
  const { host, pictures, events } = rig;
  pictures.hold = true;
  mockTimers(t);
  const gl = rig.gl();
  await outage(t, rig);
  assert.equal(host.state, 'restoring');
  rig.at(0.001);
  lifecycle.emit('hidden');
  gl.afterUpload = () => {
    throw new Error('upload refused while hidden');
  };
  pictures.release();
  await flush();
  assert.equal(host.canvas, gl.canvas);
  rig.at(4.001);
  await advance(t, 4000);
  assert.deepEqual([events, host.failure], [['lost'], null]);
  lifecycle.emit('visible');
  await advance(t);
  assert.deepEqual(events, ['lost', 'recreated']);
  assert.equal(host.failure, null);
  assert.notEqual(host.canvas, gl.canvas);
  for (const state of ['ready', 'failed']) {
    rig.gl().lose();
    await advance(t, 3000);
    assert.equal(host.state, state);
  }
});

void test('disposing with a deferred restore removes the lifecycle observer and cancels the draw', async (t) => {
  const lifecycle = new FakeLifecycle();
  const on = lifecycle.on.bind(lifecycle);
  let watchers = 0;
  lifecycle.on = (fn) => {
    watchers += 1;
    const stop = on(fn);
    return () => {
      watchers -= 1;
      stop();
    };
  };
  const rig = await openHost({ lifecycle });
  const { host, events } = rig;
  t.after(() => host.dispose());
  mockTimers(t);
  rig.gl().lose();
  lifecycle.emit('hidden');
  rig.gl().restore();
  assert.equal(watchers, 1);
  lifecycle.emit('visible');
  host.dispose();
  assert.equal(watchers, 0);
  lifecycle.emit('restored');
  await advance(t, 6000);
  assert.deepEqual([events, host.state], [['lost'], 'disposed']);
});
