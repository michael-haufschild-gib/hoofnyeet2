import assert from 'node:assert/strict';
import test from 'node:test';
import { Rectangle, Texture } from 'pixi.js';
import { Atlas, gridFrames } from '../src/index.ts';
import { openHost } from './support/host.ts';

/** A frame's rectangle and its logical size, as numbers. */
function shape(texture: Texture): number[] {
  const { x, y, width, height } = texture.frame;
  return [x, y, width, height, texture.orig.width, texture.orig.height];
}

void test('gridFrames lays keys out in rows of cells, left to right then top to bottom', () => {
  assert.deepEqual(
    [...gridFrames(['a', 'b', 'c', 'd'], 192, 3)],
    [
      ['a', { x: 0, y: 0, w: 192, h: 192 }],
      ['b', { x: 192, y: 0, w: 192, h: 192 }],
      ['c', { x: 384, y: 0, w: 192, h: 192 }],
      ['d', { x: 0, y: 192, w: 192, h: 192 }],
    ],
  );
  assert.throws(
    () => gridFrames(['a'], 64, 0),
    /\[AGENT FIX\]: a grid has at least 1 column, not 0/,
  );
});

void test('an atlas frame addresses its packed texels inside the sheet frame and reports its logical size to sprites', () => {
  const sheet = new Texture({
    source: Texture.WHITE.source,
    frame: new Rectangle(0, 0, 1, 1),
  });
  const atlas = new Atlas(sheet, [
    ['grin', { x: 0, y: 0, w: 1, h: 1 }],
    ['pack', { x: 0, y: 0, w: 1, h: 1, logicalW: 4, logicalH: 2 }],
  ]);
  assert.deepEqual(atlas.keys, ['grin', 'pack']);
  assert.deepEqual(
    [shape(atlas.frame('grin')), shape(atlas.frame('pack'))],
    [
      [0, 0, 1, 1, 1, 1],
      [0, 0, 1, 1, 4, 2],
    ],
  );
  assert.throws(
    () => atlas.frame('frown' as 'grin'),
    /\[AGENT FIX\]: the atlas of .* has no frame frown; its frames are grin, pack/,
  );
  atlas.destroy();
});

void test("an atlas's frames follow their sheet: the placeholder until the sheet's group is resident, its picture then, the placeholder again after evict", async () => {
  const { host } = await openHost();
  const sheet = host.scope('game').texture('faces');
  const atlas = host
    .scope('game')
    .own(new Atlas(sheet, gridFrames(['grin', 'scowl', 'wink'], 192, 3)));
  const wink = atlas.frame('wink');
  assert.equal(wink.source, Texture.EMPTY.source);
  await host.uploads.group('title', { loader: true });
  assert.notEqual(sheet.source, Texture.EMPTY.source);
  assert.equal(wink.source, sheet.source);
  assert.deepEqual(shape(wink), [384, 0, 192, 192, 192, 192]);
  host.uploads.evict('title');
  assert.equal(wink.source, Texture.EMPTY.source);
  host.dispose();
});

void test('destroying an atlas frees its frames and stops following the sheet, which stays whole', async () => {
  const { host } = await openHost();
  const sheet = host.scope('game').texture('faces');
  const atlas = new Atlas(sheet, gridFrames(['grin'], 192, 3));
  const grin = atlas.frame('grin');
  atlas.destroy();
  await host.uploads.group('title', { loader: true });
  assert.deepEqual([grin.destroyed, sheet.destroyed], [true, false]);
  assert.equal(sheet.listenerCount('update'), 0);
  host.dispose();
});
