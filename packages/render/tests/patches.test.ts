import assert from 'node:assert/strict';
import test from 'node:test';
import { GlLimitsSystem, TexturePool, type WebGLRenderer } from 'pixi.js';
import { poolBuckets } from '../src/pixi-patches.ts';
import { FakeCanvas, fakePage, glOf } from './support/gl.ts';
import { flush, openHost } from './support/host.ts';

void test('Pixi still batches every texture unit a driver reports, 32 of 32 (pixijs/pixijs#12336): once this fails, drop the batch cap of src/pixi-patches.ts', () => {
  const page = fakePage();
  page.driver.units = 32;
  const canvas = new FakeCanvas(page.driver);
  const gl = canvas.getContext('webgl2');
  const renderer = { gl, context: { webGLVersion: 2 } };
  const limits = new GlLimitsSystem(renderer as unknown as WebGLRenderer);
  limits.contextChange();
  assert.deepEqual([limits.maxTextures, limits.maxBatchableTextures], [32, 32]);
});

void test('a host on a driver with 32 texture units batches 8 textures at init and still 8 after a context restore', async () => {
  const page = fakePage();
  page.driver.units = 32;
  const { host, gl } = await openHost({ page });
  assert.deepEqual(
    [
      host.renderer.limits.maxTextures,
      host.renderer.limits.maxBatchableTextures,
    ],
    [32, 8],
  );
  gl().lose();
  gl().restore();
  await new Promise((resolve) => setTimeout(resolve, 5));
  await flush();
  assert.equal(host.state, 'ready');
  assert.equal(host.renderer.limits.maxBatchableTextures, 8);
  assert.equal(glOf(host.canvas), gl());
  host.dispose();
});

void test("poolBuckets reads Pixi's private TexturePool._buckets: a returned 100x60 texture is the one entry of its one 128x64 bucket, and clear(true) empties the Map; once this fails, read the pool where Pixi keeps it now", () => {
  TexturePool.clear(true);
  const texture = TexturePool.getOptimalTexture({ width: 100, height: 60 });
  TexturePool.returnTexture(texture);
  assert.deepEqual(
    [[...poolBuckets()], texture.source.pixelWidth, texture.source.pixelHeight],
    [[[texture]], 128, 64],
  );
  TexturePool.clear(true);
  assert.deepEqual([[...poolBuckets()], texture.destroyed], [[], true]);
});
