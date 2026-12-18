import assert from 'node:assert/strict';
import test from 'node:test';
import { Texture, TexturePool } from 'pixi.js';
import { pooledBytes } from '../src/meter.ts';
import { mockTimers, openHost, outage } from './support/host.ts';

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
