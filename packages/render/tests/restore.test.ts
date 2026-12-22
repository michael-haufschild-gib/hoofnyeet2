import assert from 'node:assert/strict';
import test from 'node:test';
import { Graphics, type WebGLRenderer } from 'pixi.js';
import type { GpuOwner } from '../src/index.ts';
import { glOf } from './support/gl.ts';
import {
  advance,
  countDraws,
  filePicture,
  flush,
  mockTimers,
  openHost,
  outage,
  type Rig,
} from './support/host.ts';

/** An owner that logs which renderer each restore got, and throws while `fails` says so. */
function owner(rig: Rig, fails: () => boolean = () => false) {
  const restores: ('same' | 'new')[] = [];
  const first: WebGLRenderer = rig.host.renderer;
  const gpu: GpuOwner = {
    label: 'glow',
    bytes: () => 64,
    restore(renderer) {
      restores.push(renderer === first ? 'same' : 'new');
      if (fails()) throw new Error('glow could not rebuild');
    },
    dispose: () => undefined,
  };
  return { gpu, restores };
}

void test('a lost context stops drawing and reports lost; one macrotask after the browser restores it, owners restore and targets redraw, then restored and drawing resume', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  const { host, events } = rig;
  const glow = owner(rig);
  host.scope('run').own(glow.gpu);
  let redraws = 0;
  host
    .scope('level')
    .target({ w: 8, h: 8, label: 'trail', redraw: () => (redraws += 1) });
  const draws = countDraws(rig);
  const context = rig.gl();
  context.lose();
  assert.deepEqual([events, host.state], [['lost'], 'lost']);
  host.invalidate();
  host.render();
  assert.equal(draws(), 0);
  context.restore();
  await flush();
  assert.deepEqual([glow.restores, redraws, host.state], [[], 1, 'lost']);
  await advance(t);
  assert.deepEqual([glow.restores, redraws], [['same'], 2]);
  assert.deepEqual(
    [events, host.state, host.canvas],
    [['lost', 'restored'], 'ready', context.canvas],
  );
  const before = draws();
  host.render();
  assert.equal(draws(), before + 1);
  host.dispose();
});

void test('a restore that throws recreates the renderer on a fresh canvas: the old one leaves the container with its context freed, and owners restore on the new renderer', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  const { host, page } = rig;
  let throws = 1;
  const glow = owner(rig, () => (throws -= 1) >= 0);
  host.scope('page').own(glow.gpu);
  const old = rig.gl();
  const oldRenderer = host.renderer;
  await outage(t, rig);
  assert.deepEqual(rig.events, ['lost', 'recreated']);
  assert.notEqual(host.canvas, old.canvas);
  assert.notEqual(host.renderer, oldRenderer);
  assert.deepEqual(page.container.children, [host.canvas]);
  assert.equal(glOf(host.canvas).lost, false);
  assert.deepEqual(glow.restores, ['same', 'new']);
  assert.deepEqual([old.lost, old.losses], [true, 2]);
  assert.match(host.failure ?? '', /glow could not rebuild/);
  host.dispose();
});

void test('a context still lost 3 s after the loss is given up: the renderer is recreated on a fresh canvas, with no second loseContext on the lost one', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  const { host } = rig;
  const old = rig.gl();
  old.lose();
  await advance(t, 2999);
  assert.equal(host.state, 'lost');
  await advance(t, 1);
  assert.deepEqual([rig.events, host.state], [['lost', 'recreated'], 'ready']);
  assert.notEqual(host.canvas, old.canvas);
  assert.equal(old.losses, 1);
  assert.match(host.failure ?? '', /within 3 s/);
  host.dispose();
});

void test('a restore that keeps throwing fails again after the recreate, and two failures inside 60 s end in failed with nothing recreated after', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  const { host, page } = rig;
  host.scope('game').own(owner(rig, () => true).gpu);
  await outage(t, rig);
  assert.deepEqual([rig.events, host.state], [['lost', 'failed'], 'failed']);
  const canvases = page.doc.canvases.length;
  await advance(t, 10_000);
  assert.equal(page.doc.canvases.length, canvases);
  await assert.rejects(
    host.capture(),
    /render host is failed: glow could not rebuild/,
  );
  host.dispose();
});

void test('restore failures more than 60 s apart each recreate, and the second inside a minute fails', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  let fail = false;
  rig.host.scope('page').own(
    owner(rig, () => {
      const now = fail;
      fail = false;
      return now;
    }).gpu,
  );
  for (const seconds of [0, 61, 70]) {
    rig.at(seconds);
    fail = true;
    await outage(t, rig);
  }
  assert.deepEqual(rig.events, [
    'lost',
    'recreated',
    'lost',
    'recreated',
    'lost',
    'failed',
  ]);
  rig.host.dispose();
});

void test('a shader program that fails to link while the restore draws recreates the renderer (pixijs/pixijs#12281)', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  const { host } = rig;
  host.stage.addChild(new Graphics().rect(0, 0, 10, 10).fill(0xff0000));
  host.render();
  const old = rig.gl();
  old.lose();
  old.links = false;
  old.restore();
  await advance(t);
  assert.deepEqual(rig.events, ['lost', 'recreated']);
  assert.match(host.failure ?? '', /did not link after the restore/);
  assert.equal(glOf(host.canvas).links, true);
  host.dispose();
});

void test('a loss in the middle of a restore abandons it: only the restore after the second webglcontextrestored opens the gate', async (t) => {
  const rig = await openHost({ cpuCopy: 'encoded' });
  const { host, pictures } = rig;
  await host.uploads.group('title', { loader: true });
  mockTimers(t);
  pictures.hold = true;
  await outage(t, rig);
  assert.equal(host.state, 'restoring');
  await outage(t, rig);
  pictures.release();
  await flush();
  assert.deepEqual([rig.events, host.state], [['lost', 'restored'], 'ready']);
  assert.deepEqual(pictures.redecoded, ['faces', 'faces']);
  host.dispose();
});

void test('a desktop opening binds its sheet before its first sprite, and one bitmap survives collection and restore', async (t) => {
  const rig = await openHost();
  const { host, budget } = rig;
  t.after(() => host.dispose());
  const url = '/costumes.webp';
  const file = await filePicture(rig, url, 576, 432, host.uploads.stageOpening);
  const { texture, bitmap, files } = file;
  const bill = () => [
    budget.used('gpu'),
    budget.used('imageCopies'),
    bitmap.width,
  ];
  const bytes = 576 * 432 * 4;
  assert.deepEqual(bill(), [bytes, bytes, 576]);
  host.uploads.stageOpening(texture, url, files);
  assert.deepEqual(bill(), [bytes, bytes, 576]);
  texture.source.unload();
  assert.deepEqual(bill(), [0, bytes, 576]);
  host.uploads.stageOpening(texture, url, files);
  assert.deepEqual(bill(), [bytes, bytes, 576]);
  mockTimers(t);
  await outage(t, rig);
  assert.deepEqual(bill(), [0, bytes, 576]);
  host.uploads.stageOpening(texture, url, files);
  assert.deepEqual(bill(), [bytes, bytes, 576]);
  file.release();
  assert.deepEqual(bill(), [0, 0, 0]);
});

void test('a desktop opening leaves a spare sheet unbound when it would crowd out the next screen pass', async (t) => {
  const rig = await openHost();
  const { host, budget } = rig;
  t.after(() => host.dispose());
  const used = budget.caps.gpu - 4 * 1024 * 1024;
  budget.hold('artwork', 'gpu', used);
  const url = '/visitor.webp';
  const file = await filePicture(rig, url, 416, 416, host.uploads.stageOpening);
  assert.deepEqual([budget.used('gpu'), file.bitmap.width], [used, 416]);
  budget.release('artwork');
  host.uploads.stageOpening(file.texture, url, file.files);
  assert.equal(budget.used('gpu'), 416 * 416 * 4);
  file.release();
});

void test('desktop restaging refreshes two current sheets for another fight without a texture bind or upload', async (t) => {
  const rig = await openHost();
  const { host, budget } = rig;
  t.after(() => host.dispose());
  const stage = host.uploads.stageOpening;
  const left = await filePicture(rig, '/guest.webp', 384, 416, stage);
  const right = await filePicture(rig, '/host.webp', 416, 416, stage);
  const gl = glOf(host.canvas);
  const sent = gl.uploads.length;
  let binds = 0;
  Reflect.set(gl, 'bindTexture', () => binds++);
  const { gc } = host.renderer;
  gc.now += 45_000;
  stage(left.texture, '/guest.webp', left.files);
  stage(right.texture, '/host.webp', right.files);
  const source = left.texture.source;
  assert.deepEqual(
    [source._gcLastUsed, right.texture.source._gcLastUsed],
    [gc.now, gc.now],
  );
  assert.equal(source.autoGarbageCollect, true);
  assert.deepEqual([binds, gl.uploads.length - sent], [0, 0]);
  source.unload();
  assert.equal(budget.used('gpu'), 416 * 416 * 4);
  stage(left.texture, '/guest.webp', left.files);
  assert.equal(gl.uploads.length - sent, 1);
  assert.equal(budget.used('gpu'), 800 * 416 * 4);
  left.release();
  right.release();
  assert.deepEqual([budget.used('gpu'), budget.used('imageCopies')], [0, 0]);
});
