import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite, Texture, TexturePool } from 'pixi.js';
import { DEVICE_BUDGETS } from '../../core/src/index.ts';
import { UPLOAD_POLICY } from '../src/index.ts';
import {
  advance,
  filePicture,
  flush,
  mockTimers,
  openHost,
  outage,
} from './support/host.ts';

const MB = 1024 * 1024;
const SKY = 1672 * 941 * 4;
const STAND = 1024 * 512 * 4;
const FACES = 576 * 384 * 4;

void test('phone transition offers and spare uploads keep space for every mip even when the base image fits', async (t) => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, gpu: 2 * MB + 260, imageCopies: 304 },
  });
  const { host, budget } = rig;
  t.after(() => host.dispose());
  const prop = await filePicture(rig, '/horizon.webp', 13, 5);
  prop.texture.source.autoGenerateMipmaps = true;
  host.uploads.stageBackdrop(prop.texture, 'prop');
  host.render();
  assert.equal(prop.bitmap.width, 13);
  budget.hold('targets', 'gpu', 2 * MB);
  const waiting = await filePicture(rig, '/queue.webp', 9, 8);
  host.render();
  await host.warm();
  assert.equal(prop.bitmap.width, 13);
  budget.release('targets');
  host.render();
  assert.equal(prop.bitmap.width, 0);
  assert.equal(budget.used('gpu'), 324);
  assert.equal(budget.used('imageCopies'), 304);
  assert.equal(waiting.bitmap.width, 9);
  waiting.release();
  prop.release();
  assert.equal(budget.used('gpu'), 0);
});

void test('under a loader a group uploads every picture at once, each into the one stable texture its id had from the start, and meters gpu and bitmap copies', async () => {
  const { host, gl, budget } = await openHost();
  const faces = host.scope('level').texture('faces');
  assert.equal(faces.source, Texture.EMPTY.source);
  assert.deepEqual([faces.width, faces.height], [576, 384]);
  await host.uploads.group('farm', { loader: true });
  assert.equal(host.scope('run').texture('faces'), faces);
  assert.notEqual(faces.source, Texture.EMPTY.source);
  assert.equal(faces.source.autoGarbageCollect, false);
  assert.deepEqual(gl().uploads, [SKY, STAND, FACES]);
  assert.equal(host.uploads.resident('farm'), true);
  assert.deepEqual(
    [budget.used('gpu'), budget.used('imageCopies')],
    [SKY + STAND + FACES, SKY + STAND + FACES],
  );
  host.dispose();
});

void test('in play a group uploads at most 4 MB a frame, oldest first, from render(), and resolves once the last one is up', async () => {
  const { host, gl } = await openHost();
  let work = 0;
  const stop = host.on('work', () => work++);
  let done = false;
  const load = host.uploads.group('stands', { loader: false }).then(() => {
    done = true;
  });
  await flush();
  assert.deepEqual([gl().uploads, host.uploads.pendingBytes], [[], 3 * STAND]);
  stop();
  assert.equal(work, 1);
  host.render();
  assert.deepEqual(gl().uploads, [STAND, STAND]);
  assert.equal(STAND * 2, UPLOAD_POLICY.frameBytes);
  await flush();
  assert.equal(done, false);
  host.render();
  await load;
  assert.deepEqual(
    [gl().uploads, host.uploads.pendingBytes],
    [[STAND, STAND, STAND], 0],
  );
  host.dispose();
});

void test('in play a group holding a picture over 4 MB rejects with an [AGENT FIX] error that asks for a loader, and uploads nothing', async () => {
  const { host, gl } = await openHost();
  await assert.rejects(
    host.uploads.group('farm', { loader: false }),
    /\[AGENT FIX\]: picture sky of group farm is 6293408 bytes .* uploads\.group\(farm, \{ loader: true \}\)/,
  );
  assert.ok(SKY > 4 * MB);
  host.render();
  assert.deepEqual([gl().uploads, host.uploads.resident('farm')], [[], false]);
  host.dispose();
});

void test("'encoded' copies close each bitmap after upload and meter the encoded bytes; a restore decodes them again from the loader before the gate opens", async (t) => {
  const rig = await openHost({ cpuCopy: 'encoded' });
  const { host, gl, pictures, budget } = rig;
  await host.uploads.group('title', { loader: true });
  assert.equal(pictures.bitmap('faces'), null);
  assert.deepEqual(
    [budget.used('gpu'), budget.used('imageCopies')],
    [FACES, 70_510],
  );
  mockTimers(t);
  pictures.hold = true;
  await outage(t, rig);
  assert.deepEqual([host.state, pictures.redecoded], ['restoring', ['faces']]);
  pictures.release();
  await flush();
  assert.equal(host.state, 'ready');
  assert.deepEqual(gl().uploads, [FACES, FACES]);
  assert.equal(pictures.bitmap('faces'), null);
  host.dispose();
});

void test("'bitmap' copies stay open for the texture's life, and a restore uploads them again without decoding", async (t) => {
  const rig = await openHost({ cpuCopy: 'bitmap' });
  const { host, gl, pictures } = rig;
  await host.uploads.group('title', { loader: true });
  const kept = pictures.bitmap('faces');
  assert.equal(kept?.width, 576);
  mockTimers(t);
  await outage(t, rig);
  assert.equal(host.state, 'ready');
  assert.deepEqual([pictures.redecoded, gl().uploads], [[], [FACES, FACES]]);
  assert.equal(pictures.bitmap('faces'), kept);
  host.dispose();
});

void test('a loss in the middle of a load under a loader waits for the restore, which uploads what came before again, then uploads the rest', async (t) => {
  const { host, gl } = await openHost({ cpuCopy: 'encoded' });
  mockTimers(t);
  const context = gl();
  context.afterUpload = (count) => {
    if (count === 1) context.lose();
  };
  let done = false;
  const load = host.uploads.group('farm', { loader: true }).then(() => {
    done = true;
  });
  await flush();
  assert.deepEqual([done, host.state, context.uploads], [false, 'lost', [SKY]]);
  context.restore();
  await advance(t);
  await load;
  assert.deepEqual(context.uploads, [SKY, SKY, STAND, FACES]);
  assert.equal(host.uploads.resident('farm'), true);
  host.dispose();
});

void test('a context that reads lost before its webglcontextlost arrives holds the next upload until the restore, as Chromium dispatches the loss a task later', async () => {
  const { host, gl } = await openHost();
  const context = gl();
  context.afterUpload = (count) => {
    if (count === 1) context.lost = true;
  };
  const load = host.uploads.group('farm', { loader: true });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual([host.state, context.uploads], ['ready', [SKY]]);
  context.canvas.dispatchEvent(
    new Event('webglcontextlost', { cancelable: true }),
  );
  context.restore();
  await load;
  assert.deepEqual(context.uploads, [SKY, SKY, STAND, FACES]);
  host.dispose();
});

void test('evict shows the placeholder for pictures no other resident group holds, frees their GPU textures, meters 0, and a reload swaps into the same textures', async () => {
  const { host, gl, budget } = await openHost();
  await host.uploads.group('title', { loader: true });
  await host.uploads.group('farm', { loader: true });
  const sky = host.scope('level').texture('sky');
  const faces = host.scope('level').texture('faces');
  const textures = gl().textures;
  host.uploads.evict('farm');
  assert.equal(sky.source, Texture.EMPTY.source);
  assert.notEqual(faces.source, Texture.EMPTY.source);
  assert.equal(gl().textures, textures - 2);
  assert.deepEqual(
    [host.uploads.resident('farm'), budget.used('gpu')],
    [false, FACES],
  );
  await host.uploads.group('farm', { loader: true });
  assert.equal(host.scope('level').texture('sky'), sky);
  assert.notEqual(sky.source, Texture.EMPTY.source);
  host.dispose();
});

void test('a texture asked for an id that is no picture throws an [AGENT FIX] error naming its kind', async () => {
  const { host } = await openHost();
  assert.throws(
    () => host.scope('page').texture('kick'),
    /\[AGENT FIX\]: kick is not a picture but a catalog audio entry/,
  );
  host.dispose();
});

void test('a phone binds opening files under the loader, keeps the full first pose through restore and leaves tight or lost uploads to the draw', async (t) => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, gpu: 6 * MB },
  });
  const { host, budget } = rig;
  const stage = host.uploads.stageOpening;
  const memory = () => [budget.used('imageCopies'), budget.used('gpu')];
  const sky = await filePicture(rig, '/meadow.webp', 1536, 1024, stage);
  assert.deepEqual(memory(), [8, 6 * MB]);
  const sprite = host.stage.addChild(new Sprite(sky.texture));
  const uploads = rig.gl().uploads.length;
  host.render();
  assert.equal(rig.gl().uploads.length, uploads);
  const next = await filePicture(rig, '/sky.webp', 1536, 1024, stage);
  assert.deepEqual(memory(), [6 * MB + 16, 6 * MB]);
  assert.equal(sky.files.bitmap('/meadow.webp'), null);
  assert.equal(next.files.bitmap('/sky.webp')?.width, 1536);
  next.release();
  mockTimers(t);
  const gl = rig.gl();
  gl.lose();
  const pending = await filePicture(rig, '/pony.webp', 1536, 1024, stage);
  assert.equal(pending.files.bitmap('/pony.webp')?.width, 1536);
  gl.restore();
  await advance(t);
  assert.deepEqual(
    [rig.events, memory()],
    [
      ['lost', 'restored'],
      [6 * MB + 16, 6 * MB],
    ],
  );
  assert.deepEqual(
    [sky.media, next.media, pending.media].map((m) => m.bitmaps.length),
    [2, 1, 1],
  );
  assert.equal(sky.texture.width, 1536);
  sprite.texture = pending.texture;
  sky.release();
  host.invalidate();
  host.render();
  assert.deepEqual(memory(), [8, 6 * MB]);
  sprite.destroy();
  pending.release();
  assert.deepEqual(memory(), [0, 0]);
  host.dispose();
});

void test('a phone crossfade stages the incoming sky and leaves room for two stages until the outgoing sky is released', async () => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, gpu: 40 * MB },
  });
  const { host, budget } = rig;
  const stage: typeof host.trackPicture = (picture, url, files) =>
    host.uploads.stageOpening(picture, url, files, 'crossfade');
  const old = await filePicture(
    rig,
    '/sunset.webp',
    1536,
    1024,
    host.uploads.stageOpening,
  );
  const sky = await filePicture(rig, '/night.webp', 1536, 1024, stage);
  const actor = await filePicture(rig, '/sheep.webp', 512, 512, stage);
  assert.equal(sky.files.bitmap('/night.webp'), null);
  assert.equal(actor.files.bitmap('/sheep.webp')?.height, 512);
  assert.deepEqual(
    [budget.used('gpu'), budget.used('imageCopies')],
    [12 * MB, MB + 24],
  );
  old.release();
  budget.hold('live targets', 'gpu', 26 * MB);
  const late = await filePicture(rig, '/goal.webp', 256, 512, stage);
  assert.equal(late.files.bitmap('/goal.webp')?.width, 256);
  budget.release('live targets');
  const first = new Sprite(actor.texture);
  host.stage.addChild(first);
  host.render();
  assert.equal(actor.files.bitmap('/sheep.webp'), null);
  first.destroy();
  for (const file of [sky, actor, late]) file.release();
  assert.deepEqual([budget.used('gpu'), budget.used('imageCopies')], [0, 0]);
  host.dispose();
});

void test('pressed phone copies borrow only one extra upload during travel and restore once from the same file', async (t) => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, gpu: 40 * MB },
  });
  const { budget, host } = rig;
  t.after(() => host.dispose());
  const stage: typeof host.trackPicture = (picture, url, files) =>
    host.uploads.stageOpening(picture, url, files, 'crossfade');
  budget.hold('overlap', 'imageCopies', 23 * MB);
  budget.hold('outgoing', 'gpu', 34 * MB);
  const sky = await filePicture(rig, '/trip.webp', 1024, 512, stage);
  const sheep = await filePicture(rig, '/sheep.webp', 1024, 512, stage);
  assert.deepEqual(
    [sky.bitmap.width, sheep.bitmap.width, budget.used('gpu')],
    [0, 1024, 36 * MB],
  );
  mockTimers(t);
  await outage(t, rig);
  assert.deepEqual(
    [rig.events, sky.media.bitmaps.length, sheep.media.bitmaps.length],
    [['lost', 'restored'], 2, 1],
  );
  sky.release();
  sheep.release();
  budget.release('outgoing');
  budget.release('overlap');
  assert.deepEqual([budget.used('gpu'), budget.used('imageCopies')], [0, 0]);
});

void test('a transition handoff retires a screen-width target once and preserves hot textures and spare draw space', async (t) => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: { ...DEVICE_BUDGETS.mobile, gpu: 7 * MB },
  });
  const { host, budget } = rig;
  t.after(() => host.dispose());
  host.resize({ width: 430, height: 932, dpr: 3 });
  const prop = await filePicture(rig, '/shoe.webp', 1024, 512);
  const judge = await filePicture(rig, '/wig.webp', 512, 512);
  const hot = TexturePool.getOptimalTexture({ width: 512, height: 512 });
  const fit = { width: 260, height: 280, resolution: 2 };
  const wide = TexturePool.getOptimalTexture(fit);
  assert.equal(wide.source.pixelWidth, 860);
  TexturePool.returnTexture(wide);
  TexturePool.returnTexture(hot);
  host.uploads.stageBackdrop(prop.texture, 'prop');
  host.render();
  const buck = TexturePool.getOptimalTexture(fit);
  assert.equal(buck, wide);
  TexturePool.returnTexture(buck);
  host.uploads.stageBackdrop(prop.texture, 'handoff');
  host.render();
  assert.deepEqual(
    [hot.destroyed, wide.destroyed, prop.bitmap.width, budget.used('gpu')],
    [false, true, 0, 3 * MB],
  );
  const next = TexturePool.getOptimalTexture(fit);
  TexturePool.returnTexture(next);
  host.uploads.stageBackdrop(judge.texture, 'prop');
  host.render();
  assert.deepEqual([next.destroyed, judge.bitmap.width], [false, 512]);
  prop.release();
  judge.release();
});
