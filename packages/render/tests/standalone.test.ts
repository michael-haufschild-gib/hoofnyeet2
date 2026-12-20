import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Sprite } from 'pixi.js';
import { DEVICE_BUDGETS } from '../../core/src/index.ts';
import { bitmapTexture, definePass, unownedPass } from '../src/index.ts';
import { asBitmap, FakeBitmap } from './support/gl.ts';
import {
  flush,
  mockTimers,
  openHost,
  outage,
  filePicture,
} from './support/host.ts';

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

const FILE_BYTES = 1024 * 512 * 4;

void test('a phone reserves the full scenery mip chain and evicts an idle group only when a required draw binds it', async (t) => {
  const cap = 576 * 384 * 4 + 464 * 412 * 4;
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, gpu: cap },
  });
  const { host, budget } = rig;
  t.after(() => host.dispose());
  await host.uploads.group('title', { loader: true });
  budget.use(['title'], 1);
  budget.use([], 2);
  const file = await filePicture(
    rig,
    '/place.webp',
    464,
    412,
    (texture, url, files) => {
      texture.source.autoGenerateMipmaps = true;
      host.uploads.stageOpening(texture, url, files);
    },
  );
  assert.equal(file.bitmap.width, 464);
  const sprite = host.stage.addChild(new Sprite(file.texture));
  host.render();
  assert.equal(file.texture.source.mipLevelCount, 9);
  assert.equal(budget.used('gpu'), cap + 254572);
  assert.deepEqual(host.fit().evict, ['title']);
  assert.equal(host.uploads.resident('title'), false);
  assert.equal(host.quality.get(), 0);
  mockTimers(t);
  await outage(t, rig);
  assert.equal(budget.used('gpu'), 1019244);
  assert.equal(budget.used('imageCopies'), 8);
  assert.deepEqual(file.media.requests, ['/place.webp']);
  assert.equal(file.media.bitmaps.length, 2);
  sprite.destroy();
  file.release();
  assert.equal(budget.used('gpu'), 0);
});

void test('desktop bills odd mip dimensions down to a single texel without inflating the bitmap copy', async (t) => {
  const rig = await openHost();
  const { host, budget } = rig;
  t.after(() => host.dispose());
  const file = await filePicture(rig, '/rivets.webp', 13, 5);
  file.texture.source.autoGenerateMipmaps = true;
  const sprite = host.stage.addChild(new Sprite(file.texture));
  host.render();
  const bytes = () => [budget.used('gpu'), budget.used('imageCopies')];
  assert.deepEqual(bytes(), [4 * (65 + 12 + 3 + 1), 260]);
  file.texture.source.unload();
  assert.deepEqual(bytes(), [0, 260]);
  host.invalidate();
  host.render();
  assert.deepEqual(bytes(), [324, 260]);
  sprite.destroy();
  file.release();
  assert.deepEqual(bytes(), [0, 0]);
});

void test('on a phone drawing a loose picture uploads and closes it once, leaves an unused one alone and restores it before the owners', async (t) => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: DEVICE_BUDGETS.mobile,
  });
  const { host, budget } = rig;
  const first = await filePicture(rig, '/crowd.webp?v=3');
  const next = await filePicture(rig, '/clock.webp');
  const memory = () => [budget.used('imageCopies'), budget.used('gpu')];
  assert.deepEqual(memory(), [2 * FILE_BYTES + 16, 0]);
  const sprite = host.stage.addChild(new Sprite(first.texture));
  host.uploads.stageBackdrop(next.texture);
  host.render();
  assert.deepEqual([first.bitmap.width, next.bitmap.width], [0, 1024]);
  assert.deepEqual(memory(), [FILE_BYTES + 16, FILE_BYTES]);
  assert.equal(first.texture.source.autoGarbageCollect, false);
  const decodes: number[] = [];
  host.scope('run').own({
    label: 'coat',
    bytes: () => 0,
    restore: () => {
      decodes.push(first.media.bitmaps.length);
    },
    dispose: () => undefined,
  });
  mockTimers(t);
  await outage(t, rig);
  assert.deepEqual([rig.events, decodes], [['lost', 'restored'], [2]]);
  assert.deepEqual(first.media.requests, ['/crowd.webp?v=3']);
  assert.deepEqual(
    first.media.bitmaps.map((bitmap) => bitmap.open),
    [false, false],
  );
  assert.equal(next.media.bitmaps.length, 1);
  assert.deepEqual(memory(), [FILE_BYTES + 16, FILE_BYTES]);
  sprite.destroy();
  first.release();
  next.release();
  assert.deepEqual(memory(), [0, 0]);
  host.dispose();
});

void test('under pressure idle file uploads share the four MiB allowance with load groups and leave the next oversized backdrop off the GPU', async () => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, imageCopies: 4 * FILE_BYTES + 100_000 },
  });
  const { host, budget } = rig;
  const art = await Promise.all([
    filePicture(rig, '/sky.webp', 1536, 1024),
    filePicture(rig, '/one.webp'),
    filePicture(rig, '/two.webp'),
    filePicture(rig, '/three.webp'),
    filePicture(rig, '/next.webp'),
  ]);
  const group = host.uploads.group('title', { loader: false });
  await flush();
  const widths = () => art.map(({ bitmap }) => bitmap.width);
  host.uploads.stageBackdrop(art[0].texture);
  host.render();
  await group;
  assert.deepEqual(widths(), [1536, 0, 1024, 1024, 1024]);
  host.render();
  assert.deepEqual(widths(), [1536, 0, 0, 1024, 1024]);
  host.render();
  assert.deepEqual(widths(), [1536, 0, 0, 0, 1024]);
  host.render();
  assert.deepEqual(widths(), [1536, 0, 0, 0, 1024]);
  assert.equal(budget.used('gpu'), 3 * FILE_BYTES + 576 * 384 * 4);
  for (const piece of art) piece.release();
  host.dispose();
});

void test('an on-demand upload gets its own frame before smaller loose pictures transfer in one MiB batches', async () => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, imageCopies: 32 },
  });
  const art = await Promise.all([
    filePicture(rig, '/wings.webp', 512, 256),
    filePicture(rig, '/beak.webp', 512, 256),
    filePicture(rig, '/legs.webp', 512, 256),
    filePicture(rig, '/face.webp', 512, 256),
  ]);
  const sprite = rig.host.stage.addChild(new Sprite(art[3].texture));
  const widths = () => art.map(({ bitmap }) => bitmap.width);
  rig.host.render();
  assert.deepEqual(widths(), [512, 512, 512, 0]);
  rig.host.render();
  assert.deepEqual(widths(), [0, 0, 512, 0]);
  rig.host.render();
  assert.deepEqual(widths(), [0, 0, 0, 0]);
  sprite.destroy();
  for (const piece of art) piece.release();
  rig.host.dispose();
});

void test('a bitmap copy left on desktop stays collectable after drawing and uploads again without a decode', async (t) => {
  const rig = await openHost();
  const file = await filePicture(rig, '/pilot.webp');
  const sprite = rig.host.stage.addChild(new Sprite(file.texture));
  rig.host.render();
  assert.equal(file.texture.source.autoGarbageCollect, true);
  mockTimers(t);
  await outage(t, rig);
  assert.equal(file.bitmap.width, 1024);
  assert.equal(file.media.bitmaps.length, 1);
  sprite.destroy();
  file.release();
  rig.host.dispose();
});

/** Stop a restore after the source asks for a fresh decode. */
async function heldRestore(t: TestContext) {
  const rig = await openHost({ cpuCopy: 'encoded' });
  const file = await filePicture(rig, '/paper.webp');
  const sprite = rig.host.stage.addChild(new Sprite(file.texture));
  rig.host.render();
  file.media.holdDecodes();
  mockTimers(t);
  await outage(t, rig);
  return { rig, file, sprite };
}

void test('two context losses during a file decode share the remade bitmap until the live restore uploads it', async (t) => {
  const { rig, file, sprite } = await heldRestore(t);
  await outage(t, rig);
  assert.deepEqual([file.media.heldDecodes, rig.host.state], [1, 'restoring']);
  file.media.finishDecodes();
  await flush();
  assert.deepEqual(rig.events, ['lost', 'restored']);
  assert.equal(file.files.cpuBytes, 8);
  assert.deepEqual(
    file.media.bitmaps.map((bitmap) => bitmap.open),
    [false, false],
  );
  sprite.destroy();
  file.release();
  rig.host.dispose();
});

void test('leaving a run while a lost picture decodes abandons its upload without replacing the canvas', async (t) => {
  const { rig, file, sprite } = await heldRestore(t);
  assert.equal(file.media.heldDecodes, 1);
  sprite.destroy();
  file.release();
  file.media.finishDecodes();
  await flush();
  assert.deepEqual(rig.events, ['lost', 'restored']);
  assert.deepEqual(
    [rig.budget.used('gpu'), rig.budget.used('imageCopies')],
    [0, 0],
  );
  rig.host.dispose();
});

void test('restarting while several phone pictures wait to upload clears pressure under the loader before fitting the tier', async () => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, imageCopies: 3 * FILE_BYTES + 32 },
  });
  const { host, budget } = rig;
  const art = await Promise.all([
    filePicture(rig, '/world.webp', 1536, 1024),
    filePicture(rig, '/beak.webp'),
    filePicture(rig, '/legs.webp'),
    filePicture(rig, '/wings.webp'),
  ]);
  host.render();
  assert.equal(budget.used('imageCopies'), 5 * FILE_BYTES + 32);
  const tier = host.quality.get();
  await host.warm();
  assert.deepEqual(host.fit().over, []);
  assert.equal(host.quality.get(), tier);
  assert.deepEqual(
    art.map(({ bitmap }) => bitmap.width),
    [1536, 0, 0, 0],
  );
  for (const piece of art) piece.release();
  host.dispose();
});

void test('a catalog group that pushes combined phone copies over budget brings a loose picture forward by one frame', async () => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, imageCopies: FILE_BYTES + 8 },
  });
  const { host, budget } = rig;
  const file = await filePicture(rig, '/judge.webp');
  host.render();
  assert.equal(file.bitmap.width, 1024);
  await host.uploads.group('title', { loader: true });
  host.render();
  assert.equal(budget.used('imageCopies'), 70_510 + 8);
  assert.equal(file.bitmap.width, 0);
  file.release();
  host.dispose();
});
