import assert from 'node:assert/strict';
import test from 'node:test';
import { DEVICE_BUDGETS } from '../../core/src/index.ts';
import { AssetLoader } from '../../assets/src/index.ts';
import { FakeMedia, fakePicture } from '../../testkit/src/index.ts';
import { catalog } from './support/gl.ts';
import { bitmapTexture } from '../src/index.ts';
import {
  advance,
  filePicture,
  flush,
  mockTimers,
  openHost,
  outage,
} from './support/host.ts';

const MB = 1024 * 1024;

void test('a lost phone holds fresh decodes while it restores uploaded files and stages bitmaps from the title', async (t) => {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: DEVICE_BUDGETS.mobile,
  });
  const { host, budget } = rig;
  t.after(() => host.dispose());
  const old = '/art/old.webp';
  const next = '/art/next.webp';
  const media = Object.assign(new FakeMedia(), {
    beforeBitmap: host.uploads.beforeBitmap,
  });
  media.route(old, fakePicture(512, 512)).route(next, fakePicture(64, 64));
  const files = new AssetLoader(catalog, media);
  const owner = {};
  const signal = new AbortController().signal;
  await files.loadFile(old, 'image', { owner, signal });
  const bitmap = files.bitmap(old);
  assert.ok(bitmap !== null && bitmap.width === 512);
  const texture = bitmapTexture(bitmap, old);
  host.uploads.stageOpening(texture, old, files);
  assert.equal(files.bitmap(old), null);
  mockTimers(t);
  const gl = rig.gl();
  // Chromium reports the loss before it delivers the event. A warm request
  // can otherwise reach decode in the same task.
  gl.lost = true;
  const waiting = files.loadFile(next, 'image', { owner, signal });
  await flush();
  assert.equal(host.state, 'ready');
  assert.deepEqual(media.requests, [old]);
  gl.canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  await advance(t);
  const preview = await filePicture(
    rig,
    '/art/title.webp',
    512,
    512,
    host.uploads.stageOpening,
  );
  const retired = await filePicture(
    rig,
    '/art/gone.webp',
    64,
    64,
    host.uploads.stageOpening,
  );
  retired.release();
  assert.equal(preview.bitmap.width, 512);
  assert.equal(media.bitmaps.length, 1);
  assert.equal(budget.used('imageCopies'), MB + 16);
  gl.restore();
  await advance(t);
  assert.equal(host.state, 'ready');
  assert.equal((await waiting).outcome, 'loaded');
  assert.deepEqual(media.requests, [old, next]);
  assert.equal(media.bitmaps.length, 3);
  assert.equal(preview.bitmap.width, 0);
  assert.equal(files.bitmap(next)?.width, 64);
  assert.equal(budget.used('gpu'), 2 * MB);
  assert.equal(budget.used('imageCopies'), 16);
  texture.destroy(true);
  preview.release();
  files.release(owner);
  assert.deepEqual([budget.used('gpu'), budget.used('imageCopies')], [0, 0]);
});

void test('disposing a lost phone releases the opening wait without attempting an upload', async (t) => {
  const { host, gl } = await openHost({ cpuCopy: 'encoded' });
  mockTimers(t);
  gl().lose();
  const waiting = host.uploads.beforeBitmap?.();
  assert.ok(waiting instanceof Promise);
  host.dispose();
  await assert.rejects(waiting, /disposed/);
});

void test('a phone binds a title picture which arrived during owner restore before the first draw', async (t) => {
  const rig = await openHost({ cpuCopy: 'encoded' });
  const { host } = rig;
  t.after(() => host.dispose());
  mockTimers(t);
  const late: Awaited<ReturnType<typeof filePicture>>[] = [];
  host.scope('game').own({
    label: 'already decoded',
    bytes: () => 0,
    async restore() {
      late.push(
        await filePicture(
          rig,
          '/art/guest.webp',
          512,
          512,
          host.uploads.stageOpening,
        ),
      );
    },
    dispose() {
      for (const page of late) page.release();
    },
  });
  await outage(t, rig);
  assert.equal(host.state, 'ready');
  assert.equal(late.length, 1);
  assert.equal(late[0]?.bitmap.width, 0);
});
