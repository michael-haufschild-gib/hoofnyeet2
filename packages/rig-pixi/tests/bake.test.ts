import assert from 'node:assert/strict';
import test from 'node:test';
import { definePass } from '../../render/src/index.ts';
import { Rectangle, Texture, TextureSource } from 'pixi.js';
import { bake, type BakeHost } from '../src/index.ts';
import { RecordingRenderer, TestGpuScope, TestPasses } from './support/gpu.ts';

/** A recolour pass in the shape of Fury's pony palette: a coat and a mane colour. */
const PALETTE = definePass({
  id: 'palette',
  essential: true,
  glsl: 'uniform vec3 uCoat; uniform vec3 uMane; void main() { vec4 c = texture(uTexture, vTextureCoord); finalColor = vec4(mix(c.rgb, uCoat, 0.5) + uMane * 0.0, c.a); }',
  uniforms: {
    uCoat: { value: [1, 1, 1], type: 'vec3<f32>' },
    uMane: { value: [0, 0, 0], type: 'vec3<f32>' },
  },
  mode: () => 'full',
});

/** A 46 by 30 px picture on a source of its own. */
function picture(): Texture {
  return new Texture({
    source: new TextureSource({ width: 46, height: 30, label: 'pony' }),
    frame: new Rectangle(0, 0, 46, 30),
    label: 'pony',
  });
}

/** A host of a recording renderer and test passes, and a scope to bake in. */
function opened() {
  const host = { renderer: new RecordingRenderer(), passes: new TestPasses() };
  return { host, scope: new TestGpuScope() };
}

void test('bake draws the picture once through the pass into a cleared target of its size, with the uniforms given over the pass own', () => {
  const { host, scope } = opened();
  const src = picture();
  const baked = bake(host, scope, src, PALETTE, { uCoat: [0.2, 0.4, 0.6] });
  assert.deepEqual(
    [baked.width, baked.height, host.renderer.drawn.length],
    [46, 30, 1],
  );
  const [drawn] = host.renderer.drawn;
  assert.equal(drawn?.texture, src);
  assert.equal(drawn?.target, baked);
  assert.equal(drawn?.clear, true);
  assert.equal(drawn?.filters.length, 1);
  assert.equal(drawn?.area, undefined);
  assert.equal(drawn?.filters[0]?.clipToViewport, true);
  assert.deepEqual(drawn?.uniforms, {
    uCoat: [0.2, 0.4, 0.6],
    uMane: [0, 0, 0],
  });
  assert.deepEqual(host.passes.live(), ['palette:full']);
});

void test('bake draws again once per swap of the picture source, after a restore, and always on the renderer the host holds then, never one it kept', () => {
  const { host, scope } = opened();
  const src = picture();
  const baked = bake(host, scope, src, PALETTE);
  src.update();
  src.source = new TextureSource({ width: 46, height: 30, label: 'resident' });
  src.update();
  const first = host.renderer;
  host.renderer = new RecordingRenderer();
  scope.restore();
  assert.deepEqual(
    [
      first.drawn.length,
      first.drawn.map((d) => d.target === baked),
      host.renderer.drawn.map((d) => d.target === baked),
    ],
    [2, [true, true], [true]],
  );
  assert.equal(host.renderer.drawn[0]?.texture?.source.label, 'resident');
});

void test('a baked sprite rebuilds discarded batch instructions on target restore and reuses the new batch on source swap', () => {
  const src = picture();
  const scope = new TestGpuScope();
  const rebuilds: boolean[] = [];
  const renderer: BakeHost['renderer'] = {
    render({ container }) {
      container.enableRenderGroup();
      rebuilds.push(container.renderGroup.structureDidChange);
      container.renderGroup.structureDidChange = false;
    },
  };
  bake({ renderer, passes: new TestPasses() }, scope, src, PALETTE);
  scope.restore();
  src.source = new TextureSource({ width: 46, height: 30, label: 'resident' });
  assert.deepEqual(rebuilds, [true, true, false]);
  scope.dispose();
});

void test('a bake made while the renderer cannot draw waits for the restore to draw its target, then draws as any other', () => {
  const { host, scope } = opened();
  scope.drawable = false;
  const baked = bake(host, scope, picture(), PALETTE);
  assert.equal(host.renderer.drawn.length, 0);
  scope.restore();
  assert.deepEqual(
    host.renderer.drawn.map((d) => d.target === baked),
    [true],
  );
});

void test('a bake ends with its scope: live() lists its pass, target and sprite until dispose, which frees the target and stops following the picture', () => {
  const { host, scope } = opened();
  const src = picture();
  const baked = bake(host, scope, src, PALETTE);
  assert.deepEqual(scope.live(), [
    'level:pass:palette',
    'level:bake:palette:pony',
    'level:bake:palette:pony:sprite',
  ]);
  assert.equal(src.listenerCount('update'), 1);
  scope.dispose();
  src.update();
  assert.deepEqual(
    [
      scope.live(),
      baked.destroyed,
      src.destroyed,
      src.listenerCount('update'),
      host.renderer.drawn.length,
    ],
    [[], true, false, 0, 1],
  );
});

void test('bake shares a palette scratch size without resizing the picture on draw, source swap or restore', () => {
  const { host, scope } = opened();
  const src = picture();
  const baked = bake(host, scope, src, PALETTE, {}, { width: 64, height: 75 });
  src.source = new TextureSource({ width: 46, height: 30, label: 'resident' });
  scope.restore();
  assert.equal(host.renderer.drawn.length, 3);
  for (const draw of host.renderer.drawn) {
    assert.equal(draw.target, baked);
    assert.deepEqual(draw.area, new Rectangle(0, 0, 64, 75));
    assert.equal(draw.filters[0]?.clipToViewport, false);
  }
  assert.deepEqual(
    [baked.width, baked.height, scope.bytes()],
    [46, 30, 46 * 30 * 4],
  );
  scope.dispose();
  assert.equal(baked.destroyed, true);
});

void test('bake grows either scratch axis that would crop a larger source', () => {
  const { host, scope } = opened();
  bake(host, scope, picture(), PALETTE, {}, { width: 36, height: 50 });
  assert.deepEqual(host.renderer.drawn[0]?.area, new Rectangle(0, 0, 46, 50));
  scope.dispose();
});
