import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Container,
  GlLimitsSystem,
  Graphics,
  Rectangle,
  Text,
  TexturePool,
  type WebGLRenderer,
} from 'pixi.js';
import { definePass, reclaimLargeTargets, unownedPass } from '../src/index.ts';
import { pooledBytes } from '../src/meter.ts';
import { poolBuckets } from '../src/pixi-patches.ts';
import { FakeCanvas, fakePage, glOf } from './support/gl.ts';
import {
  advance,
  frames as displayFrames,
  flush,
  mockTimers,
  openHost,
  openPhoneHost,
  outage,
  type Rig,
} from './support/host.ts';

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

function plane(
  { host }: Rig,
  area: Rectangle,
  kind: 'distant' | 'scene' | 'actor' | 'hat',
) {
  const pass = definePass({
    id: kind,
    plane: kind === 'distant' || kind === 'scene' ? kind : undefined,
    essential: true,
    uniforms: {},
    glsl: 'void main() { finalColor = texture(uTexture, vTextureCoord); }',
    mode: () => 'full',
  });
  const layer = host.stage.addChild(new Container());
  layer.addChild(new Graphics().rect(0, 0, 32, 32).fill(0xffffff));
  const level = host.scope('level');
  const filter = (
    kind === 'hat' || kind === 'scene'
      ? level.own(unownedPass(pass))
      : host.passes.use(pass, level)
  ).filter;
  layer.filterArea = area;
  layer.filters = filter;
  const frames: number[][] = [];
  const samples = new Set<number>();
  const apply = filter.apply.bind(filter);
  filter.apply = function (system, input, output, clear) {
    const { source, frame } = input;
    samples.add(input.uid);
    frames.push([
      frame.width,
      frame.height,
      source.resolution,
      source.pixelWidth,
      source.pixelHeight,
    ]);
    assert.deepEqual(
      [
        source.alphaMode,
        source.style.addressMode,
        source.style.scaleMode,
        source.autoGenerateMipmaps,
      ],
      ['premultiply-alpha-on-upload', 'clamp-to-edge', 'linear', false],
    );
    apply(system, input, output, clear);
  };
  return { layer, filter, frames, samples };
}

void test('a 2× tablet shares one backing across clipped scenery and three sizes of padded actor without losing a physical texel', async (t) => {
  const rig = await openPhoneHost(t);
  const { host } = rig;
  host.resize({ width: 1366, height: 1024, dpr: 2 });
  const sky = plane(rig, new Rectangle(-50, -1, 1466, 825), 'distant');
  const actor = plane(rig, new Rectangle(100, 10, 392, 402), 'actor');
  actor.filter.padding = 4;
  const size = Reflect.get(TexturePool, 'getOptimalSize');
  host.render();
  for (const area of [
    new Rectangle(100, 10, 492, 640),
    new Rectangle(100, 10, 530.5, 641.5),
  ]) {
    actor.layer.filterArea = area;
    host.invalidate();
    host.render();
  }
  assert.equal(pooledBytes(), 1366 * 1366 * 4);
  assert.equal(new Set([...sky.samples, ...actor.samples]).size, 1);
  assert.deepEqual(sky.frames[0], [1366, 824, 1, 1366, 1366]);
  assert.deepEqual(actor.frames, [
    [400, 410, 2, 1366, 1366],
    [500, 648, 2, 1366, 1366],
    [538.5, 649.5, 2, 1366, 1366],
  ]);
  assert.equal(Reflect.get(TexturePool, 'getOptimalSize'), size);
});

void test('the mobile filter pool follows rotation, restoration and a new renderer, then leaves a phone at device density', async (t) => {
  const rig = await openPhoneHost(t);
  const { host } = rig;
  mockTimers(t);
  host.resize({ width: 834, height: 1194, dpr: 2 });
  const sky = plane(rig, new Rectangle(0, 0, 1194, 1194), 'distant');
  host.render();
  assert.deepEqual(sky.frames.at(-1), [834, 1194, 1, 1194, 1194]);
  host.resize({ width: 1194, height: 834, dpr: 2 });
  host.render();
  await outage(t, rig);
  assert.deepEqual(sky.frames.at(-1), [1194, 834, 1, 1194, 1194]);
  const first = host.renderer;
  rig.gl().lose();
  await advance(t, 3000);
  assert.notEqual(host.renderer, first);
  assert.deepEqual(rig.events, ['lost', 'restored', 'lost', 'recreated']);
  assert.deepEqual(sky.frames.at(-1), [1194, 834, 1, 1194, 1194]);
  sky.layer.filterArea = new Rectangle(0, 0, 1600, 1024);
  host.resize({ width: 1600, height: 1024, dpr: 2 });
  drawStage(rig);
  assert.deepEqual(sky.frames.at(-1), [1600, 1024, 1, 1600, 1536]);
  const actor = plane(rig, new Rectangle(0, 0, 785, 790), 'actor');
  drawStage(rig);
  actor.layer.filterArea = new Rectangle(0, 0, 785, 803);
  drawStage(rig);
  assert.deepEqual(actor.frames.at(-1), [785, 803, 2, 1600, 1636]);
  assert.equal(actor.samples.size, 1);
  assert.equal(pooledBytes(), 1600 * 1636 * 4);
  host.resize({ width: 430, height: 932, dpr: 2 });
  host.render();
  assert.deepEqual(sky.frames.at(-1), [430, 932, 2, 860, 1864]);
});

void test('a failed tablet draw restores Pixi sizing before another desktop host draws at the same dimensions', async (t) => {
  const mobile = await openPhoneHost(t);
  const desktop = await openHost();
  t.after(() => desktop.host.dispose());
  const view = { width: 1366, height: 1024, dpr: 2 };
  mobile.host.resize(view);
  desktop.host.resize(view);
  const broken = plane(mobile, new Rectangle(0, 0, 1366, 824), 'distant');
  const sky = plane(desktop, new Rectangle(0, 0, 1366, 824), 'distant');
  const size = Reflect.get(TexturePool, 'getOptimalSize');
  broken.layer.filterArea = undefined;
  broken.layer.getFastGlobalBounds = () => {
    throw new Error('lost bounds');
  };
  assert.throws(() => mobile.host.render(), /lost bounds/);
  assert.equal(Reflect.get(TexturePool, 'getOptimalSize'), size);
  assert.equal(broken.filter.resolution, 'inherit');
  desktop.host.render();
  assert.deepEqual(sky.frames, [[1366, 824, 2, 2732, 2048]]);
});

function drawStage({ host }: Rig) {
  host.invalidate();
  host.render();
}

void test('retiring a run of long 2× captions releases their bins without reallocating the tablet backing', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  host.resize({ width: 1366, height: 1024, dpr: 2 });
  const sky = plane(rig, new Rectangle(0, 0, 1366, 824), 'distant');
  const words = host.stage.addChild(
    new Text({ text: 'TRACK', style: { fontSize: 32 } }),
  );
  const backdrop = 1366 * 1366 * 4;
  for (let count = 8; count <= 30; count++) {
    words.text = 'W'.repeat(count);
    drawStage(rig);
  }
  words.destroy();
  drawStage(rig);
  assert.equal(sky.samples.size, 1);
  assert.equal(pooledBytes(), backdrop);
  assert.ok(budget.used('gpu') >= backdrop);
  assert.ok(budget.used('gpu') <= backdrop + 512 * 1024);
});

void test('a tablet tear keeps device density when both planes fit, and holds one decision per volley when the next shot is tight', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  host.resize({ width: 1024, height: 1366, dpr: 2 });
  const shot = plane(rig, new Rectangle(0, 0, 1024, 1366), 'scene');
  const sky = plane(rig, new Rectangle(0, 0, 1024, 838), 'distant');
  shot.layer.addChild(sky.layer);
  const actor = plane(rig, new Rectangle(0, 0, 445, 524.5), 'actor');
  const mb = 1024 * 1024;
  shot.filter.enabled = false;
  budget.hold('cast', 'gpu', 134 * mb);
  drawStage(rig);
  assert.equal(pooledBytes(), 1366 * 1366 * 4);
  shot.filter.enabled = true;
  drawStage(rig);
  assert.deepEqual(shot.frames[0], [1024, 1366, 2, 2048, 2732]);
  assert.deepEqual(sky.frames.at(-1), [1024, 838, 1, 1024, 838]);
  assert.deepEqual(actor.frames.at(-1), [445, 524.5, 2, 2048, 2732]);
  assert.equal(pooledBytes(), (2048 * 2732 + 1024 * 838) * 4);
  drawStage(rig);
  assert.equal(shot.samples.size, 1);
  shot.filter.enabled = false;
  assert.equal(reclaimLargeTargets(), 0);
  drawStage(rig);
  budget.hold('cast', 'gpu', 140 * mb);
  shot.filter.enabled = true;
  drawStage(rig);
  assert.deepEqual(shot.frames.at(-1), [1024, 1366, 1, 1366, 1366]);
  assert.deepEqual(sky.frames.at(-1), [1024, 838, 1, 1024, 838]);
  assert.deepEqual(actor.frames.at(-1), [445, 524.5, 2, 1366, 1366]);
  budget.release('cast');
  drawStage(rig);
  assert.equal(shot.samples.size, 2);
  assert.equal(pooledBytes(), (1024 * 838 + 1366 * 1366) * 4);
});

void test('a tall 2× silhouette and its nested hat keep both full frames without a bucket for every tilt', async (t) => {
  const rig = await openPhoneHost(t);
  rig.host.resize({ width: 1366, height: 1024, dpr: 2 });
  const shot = plane(rig, new Rectangle(0, 0, 1366, 1024), 'scene');
  shot.filter.enabled = false;
  const sky = plane(rig, new Rectangle(0, 0, 1366, 824), 'distant');
  shot.layer.addChild(sky.layer);
  const actor = plane(rig, new Rectangle(0, 0, 500, 630), 'actor');
  const hat = plane(rig, new Rectangle(0, 0, 110, 290), 'hat');
  actor.layer.addChild(hat.layer);
  drawStage(rig);
  actor.layer.filterArea = new Rectangle(0, 0, 632, 835.5);
  hat.layer.filterArea = new Rectangle(0, 0, 335, 403.5);
  drawStage(rig);
  assert.deepEqual(actor.frames.at(-1), [632, 835.5, 2, 1366, 1708]);
  assert.deepEqual(hat.frames.at(-1), [335, 403.5, 2, 683, 854]);
  actor.layer.filterArea = new Rectangle(0, 0, 400, 400);
  hat.layer.filterArea = new Rectangle(0, 0, 310, 124);
  drawStage(rig);
  drawStage(rig);
  assert.equal(sky.samples.size, 2);
  assert.equal(actor.samples.size, 2);
  assert.equal(hat.samples.size, 2);
  assert.equal(pooledBytes(), (1366 * 1708 + 683 * 854) * 4);
  // A new shot reclaims the oversized idle pool before it asks for a
  // plane, but its next frame will have to back the swinging hat again.
  assert.equal(reclaimLargeTargets(), 0);
  rig.budget.hold('cast', 'gpu', 134 * 1024 * 1024);
  shot.filter.enabled = true;
  drawStage(rig);
  assert.deepEqual(shot.frames[0], [1366, 1024, 1, 1366, 1708]);
  assert.equal(rig.budget.plan().dropTier, false);
});

void test('a 1194×834 volley releases its second plane once on expiry even below the usual pool threshold', async (t) => {
  const rig = await openPhoneHost(t);
  rig.host.resize({ width: 1194, height: 834, dpr: 2 });
  const shot = plane(rig, new Rectangle(0, 0, 1194, 834), 'scene');
  const sky = plane(rig, new Rectangle(0, 0, 1194, 674), 'distant');
  shot.layer.addChild(sky.layer);
  rig.budget.hold('cast', 'gpu', 147 * 1024 * 1024);
  drawStage(rig);
  assert.equal(reclaimLargeTargets(), (1194 * 1194 + 1194 * 674) * 4);
  shot.filter.enabled = false;
  drawStage(rig);
  drawStage(rig);
  assert.equal(pooledBytes(), 1194 * 1194 * 4);
  assert.equal(sky.samples.size, 2);
});

void test('a crowded 2× phone reuses the sharp scene target and softens only the nested backdrop for that shot', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  host.resize({ width: 430, height: 932, dpr: 2 });
  const shot = plane(rig, new Rectangle(0, 0, 430, 932), 'scene');
  const sky = plane(rig, new Rectangle(0, 0, 430, 561), 'distant');
  shot.layer.addChild(sky.layer);
  const actor = plane(rig, new Rectangle(10, 10, 180, 252), 'actor');
  shot.filter.enabled = false;
  drawStage(rig);
  assert.deepEqual(sky.frames[0], [430, 561, 2, 860, 1864]);
  budget.hold('cast', 'gpu', 148 * 1024 * 1024);
  shot.filter.enabled = true;
  drawStage(rig);
  assert.deepEqual(sky.frames.at(-1), [430, 561, 1, 430, 561]);
  assert.deepEqual(shot.frames.at(-1), [430, 932, 2, 860, 1864]);
  assert.deepEqual(actor.frames.at(-1), [180, 252, 2, 860, 1864]);
  assert.equal(pooledBytes(), (860 * 1864 + 430 * 561) * 4);
  budget.release('cast');
  drawStage(rig);
  assert.deepEqual(sky.frames.at(-1), [430, 561, 1, 430, 561]);
  shot.filter.enabled = false;
  drawStage(rig);
  assert.deepEqual(sky.frames.at(-1), [430, 561, 2, 860, 1864]);
  actor.layer.filterArea = new Rectangle(10, 10, 280, 332);
  drawStage(rig);
  assert.deepEqual(actor.frames.at(-1), [280, 332, 2, 860, 1864]);
  assert.equal(actor.samples.size, 2);
  shot.filter.enabled = true;
  drawStage(rig);
  assert.deepEqual(sky.frames.at(-1), [430, 561, 2, 860, 1864]);
});

void test('a tablet tear and actor share a single 1.7× target across a rounded viewport edge', async (t) => {
  const rig = await openPhoneHost(t);
  rig.host.resize({ width: 1024, height: 1366, dpr: 2 });
  displayFrames(rig.host, 0, 4.5, true);
  const shot = plane(rig, new Rectangle(-30, -30, 1084, 1426), 'scene');
  const actor = plane(rig, new Rectangle(0, 0, 445, 524), 'actor');
  drawStage(rig);
  drawStage(rig);
  assert.equal(rig.host.renderer.resolution, 1.7);
  assert.deepEqual(shot.frames[0]?.slice(3), [1742, 2322]);
  assert.deepEqual(actor.samples, shot.samples);
  assert.equal(pooledBytes(), 1742 * 2322 * 4);
  shot.filter.enabled = false;
  drawStage(rig);
  assert.equal(pooledBytes(), 1366 * 1366 * 4);
});
