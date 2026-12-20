import assert from 'node:assert/strict';
import test from 'node:test';
import { TexturePool } from 'pixi.js';
import { DEVICE_BUDGETS } from '../../core/src/index.ts';
import { FakeRenderHost } from '../../testkit/src/index.ts';
import { pooledBytes } from '../src/meter.ts';
import { frames, mockTimers, openHost, outage } from './support/host.ts';

void test('govern() moves the tier down after slow frames: the drawing buffer shrinks to 0.85 of 2 device px, the texture pool empties and quality reports it', async () => {
  const { host } = await openHost();
  const tiers: number[] = [];
  host.quality.subscribe((tier) => tiers.push(tier));
  TexturePool.returnTexture(
    TexturePool.getOptimalTexture({ width: 64, height: 64 }),
  );
  assert.equal(pooledBytes(), 64 * 64 * 4);
  assert.equal(host.renderer.resolution, 2);
  let ms = frames(host, 0, 3.5, true);
  assert.deepEqual([tiers, host.renderer.resolution], [[], 2]);
  ms = frames(host, ms, 1, true);
  assert.deepEqual(
    [tiers, host.quality.get(), host.renderer.resolution],
    [[1], 1, 1.7],
  );
  assert.equal(pooledBytes(), 0);
  assert.equal(host.govern(ms + 16, true), 1);
  host.dispose();
});

void test('a tier the budget dropped is a floor: smooth frames never bring quality back above it', async () => {
  const { host } = await openHost({
    caps: { ...DEVICE_BUDGETS.desktop, gpu: 1024 },
  });
  host
    .scope('level')
    .target({ w: 64, h: 64, label: 'trail', redraw: () => undefined });
  const plan = host.fit();
  assert.equal(plan.dropTier, true);
  assert.equal(host.quality.get(), 1);
  frames(host, 0, 60, false);
  assert.equal(host.quality.get(), 1);
  host.loaded(61_000, 'resume');
  for (let i = 0; i <= 1800; i++)
    host.govern(61_000 + (i * 1000) / 120, true, 120);
  assert.equal(host.quality.get(), 1);
  host.dispose();
});

void test('the renderer and its fake forget missed slots at resume and count new misses without a load hold', async () => {
  const { host } = await openHost();
  for (const render of [host, new FakeRenderHost()]) {
    render.govern(0, true, 60);
    for (let i = 1; i <= 90; i++) render.govern((i * 1000) / 30, true, 60);
    render.loaded(3000, 'resume');
    for (let i = 1; i <= 90; i++)
      render.govern(3000 + (i * 1000) / 30, true, 60);
    assert.equal(render.quality.get(), 0);
    for (let i = 1; i <= 45; i++)
      render.govern(6000 + (i * 1000) / 30, true, 60);
    assert.equal(render.quality.get(), 1);
    render.dispose();
  }
});

void test('a restored context counts as a load: slow frames in the 3 s after it move no tier', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  const { host } = rig;
  const lost = frames(host, 0, 3.9, true);
  assert.equal(host.quality.get(), 0);
  rig.at(lost / 1000);
  await outage(t, rig);
  assert.deepEqual(rig.events, ['lost', 'restored']);
  frames(host, lost, 2.9, true);
  assert.equal(host.quality.get(), 0);
  frames(host, lost + 2900, 4.5, true);
  assert.equal(host.quality.get(), 1);
  host.dispose();
});
