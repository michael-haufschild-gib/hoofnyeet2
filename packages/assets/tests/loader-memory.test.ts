import assert from 'node:assert/strict';
import test from 'node:test';
import { decodableCopy } from '../src/index.ts';
import {
  FARM_BYTES,
  FARM_CPU_BYTES,
  live,
  loaderOver,
  servedMedia,
  settle,
} from './support/fixture.ts';

void test('cpuBytes drops by 4 per pixel when the render host closes a bitmap, and redecode makes a new open bitmap from the kept bytes', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  await loader.load('farm', { owner: {}, signal: live() });
  loader.bitmap('faces')?.close();
  assert.equal(loader.bitmap('faces'), null);
  assert.equal(loader.cpuBytes, FARM_CPU_BYTES - 4 * 30 * 20);
  const [first, second] = await Promise.all([
    loader.redecode('faces'),
    loader.redecode('faces'),
  ]);
  assert.equal(first, second);
  assert.deepEqual([first.width, first.height], [30, 20]);
  assert.equal(loader.bitmap('faces'), first);
  assert.equal(media.bitmaps.length, 3);
  assert.equal(loader.cpuBytes, FARM_CPU_BYTES);
  assert.equal(await loader.redecode('faces'), first);
  assert.equal(media.bitmaps.length, 3);
});

void test('redecode of a picture no owner holds, or of a sound, rejects with an [AGENT FIX] that names it', async () => {
  const loader = loaderOver(servedMedia());
  await assert.rejects(
    loader.redecode('pony'),
    /\[AGENT FIX\]: redecode\(pony\) needs the kept bytes/,
  );
  await loader.load('farm', { owner: {}, signal: live() });
  await assert.rejects(loader.redecode('farm'), /redecode\(farm\)/);
});

void test('a redecode that finishes after its picture was released closes the new bitmap and rejects', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const owner = {};
  await loader.load('farm', { owner, signal: live() });
  loader.bitmap('pony')?.close();
  media.holdDecodes();
  const late = loader.redecode('pony');
  loader.release(owner);
  media.finishDecodes();
  await assert.rejects(late, /pony was released while it was decoded again/);
  assert.equal(media.bitmaps.at(-1)?.open, false);
  assert.equal(loader.cpuBytes, 0);
});

void test('release frees only the entries no other owner holds: their bitmaps close, their bytes go, and cpuBytes counts the rest', async () => {
  const media = servedMedia();
  const loader = loaderOver(media);
  const [boot, farm] = [{}, {}];
  await loader.load('boot', { owner: boot, signal: live() });
  await loader.load('farm', { owner: farm, signal: live() });
  loader.release(farm);
  assert.equal(loader.encoded('farm'), null);
  assert.equal(loader.bitmap('pony'), null);
  assert.equal(loader.cpuBytes, 64 + 4 * 30 * 20);
  loader.release(boot);
  await settle();
  assert.equal(loader.cpuBytes, 0);
  assert.deepEqual(
    media.bitmaps.map((bitmap) => bitmap.open),
    [false, false],
  );
});

void test('decodableCopy hands out a buffer of its own, so detaching it, as decodeAudioData does, leaves the loader bytes intact', async () => {
  const loader = loaderOver(servedMedia());
  await loader.load('farm', { owner: {}, signal: live() });
  const bytes = loader.encoded('farm');
  assert.ok(bytes instanceof Uint8Array);
  const copy = decodableCopy(bytes);
  assert.equal(copy.byteLength, 48);
  const moved = structuredClone(copy, { transfer: [copy] });
  assert.deepEqual([copy.byteLength, moved.byteLength], [0, 48]);
  assert.deepEqual(loader.encoded('farm'), FARM_BYTES);
});
