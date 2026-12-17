import assert from 'node:assert/strict';
import test from 'node:test';
import { GlLimitsSystem, type WebGLRenderer } from 'pixi.js';
import { FakeCanvas, fakePage, glOf } from './support/gl.ts';
import { flush, openHost } from './support/host.ts';

void test('Pixi 8.16 still batches every texture unit a driver reports, 32 of 32 (pixijs/pixijs#12336): once this fails, drop the batch cap of src/pixi-patches.ts', () => {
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
