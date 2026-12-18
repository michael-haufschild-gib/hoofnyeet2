import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite } from 'pixi.js';
import { bitmapTexture, definePass, unownedPass } from '../src/index.ts';
import { asBitmap, FakeBitmap } from './support/gl.ts';
import { openHost } from './support/host.ts';

/** A glint: full at tiers 0-1, cheap at 2, off at 3. */
const GLINT = definePass({
  id: 'glint',
  essential: false,
  glsl: 'uniform float uGlint;\nvoid main() { finalColor = texture(uTexture, vTextureCoord) * uGlint; }\n',
  uniforms: { uGlint: { value: 1, type: 'f32' } },
  mode: (tier) => (['full', 'full', 'cheap', 'off'] as const)[tier],
});

void test('unownedPass draws a pass at the mode of the tier it is given, with uniforms of its own, and no host lists or moves it', async () => {
  const { host } = await openHost();
  const at0 = unownedPass(GLINT);
  const at2 = unownedPass(GLINT, 2);
  const at3 = unownedPass(GLINT, 3);
  assert.deepEqual([at0.mode, at2.mode, at3.mode], ['full', 'cheap', 'off']);
  assert.deepEqual(
    [at0.filter.enabled, at2.filter.enabled, at3.filter.enabled],
    [true, true, false],
  );
  at0.uniforms.uGlint = 0.5;
  assert.deepEqual([at2.uniforms.uGlint, GLINT.uniforms.uGlint.value], [1, 1]);
  assert.deepEqual(host.passes.live(), []);
  const sprite = new Sprite();
  sprite.filters = [at0.filter];
  host.stage.addChild(sprite);
  host.render();
  for (const pass of [at0, at2, at3]) pass.dispose();
  assert.equal(at0.filter.glProgram, null);
  sprite.destroy();
  host.dispose();
});

void test('unownedPass refuses a handle written by hand that turns an essential pass off, as passes.use does', () => {
  const forged = { ...GLINT, essential: true };
  assert.throws(
    () => unownedPass(forged, 3),
    /\[AGENT FIX\]: pass glint is essential but its mode at tier 3 is 'off'/,
  );
});

void test('a pass defined with highp precision compiles its fragment at highp, and one defined without at mediump', async () => {
  const rig = await openHost();
  const fine = unownedPass(
    definePass({
      id: 'fine',
      essential: true,
      precision: 'highp',
      glsl: 'void main() { finalColor = vec4(vUnit, 0.0, 1.0); }\n',
      uniforms: {},
      mode: () => 'full',
    }),
  );
  const plain = unownedPass(GLINT);
  for (const pass of [fine, plain]) {
    const sprite = new Sprite();
    sprite.setSize(8, 8);
    sprite.filters = [pass.filter];
    rig.host.stage.addChild(sprite);
  }
  rig.host.render();
  const fragmentOf = (id: string) =>
    rig.gl().sources.find((source) => source.includes(`pass-${id}-fragment`)) ??
    '';
  assert.match(fragmentOf('fine'), /precision highp float;/);
  assert.match(fragmentOf('glint'), /precision mediump float;/);
  for (const pass of [fine, plain]) pass.dispose();
  rig.host.dispose();
});

void test('bitmapTexture shows its bitmap at its size, collectable by Pixi, and destroy(true) frees the GPU copy while leaving the bitmap open', async () => {
  const rig = await openHost();
  const bitmap = new FakeBitmap(40, 30);
  const texture = bitmapTexture(asBitmap(bitmap), '/art/sprites/hay.webp');
  assert.deepEqual([texture.width, texture.height], [40, 30]);
  assert.equal(texture.source.resource, bitmap);
  assert.equal(texture.source.autoGarbageCollect, true);
  assert.equal(texture.label, '/art/sprites/hay.webp');
  const textures = rig.gl().textures;
  const sprite = new Sprite(texture);
  rig.host.stage.addChild(sprite);
  rig.host.render();
  assert.equal(rig.gl().textures, textures + 1);
  assert.deepEqual(rig.gl().uploads.slice(-1), [40 * 30 * 4]);
  sprite.destroy();
  texture.destroy(true);
  assert.equal(rig.gl().textures, textures);
  assert.equal(bitmap.closed, false);
  rig.host.dispose();
});
