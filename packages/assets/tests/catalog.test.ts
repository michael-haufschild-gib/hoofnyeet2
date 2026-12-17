import assert from 'node:assert/strict';
import test from 'node:test';
import { AssetLoader, type Catalog, defineCatalog } from '../src/index.ts';
import { FakeMedia } from './support/fixture.ts';

const SIZE = { gpu: 2400, imageCopies: 64, audio: 0, encodedAudio: 0 };

void test('defineCatalog merges the images, sounds and fonts sections into one map of entries with their kinds, and keeps groups and sizes', () => {
  const catalog = defineCatalog({
    images: { faces: { url: '/arcade/faces.webp', bytes: 64, w: 30, h: 20 } },
    sounds: {
      farm: {
        url: '/audio/farm.mp3',
        bytes: 9,
        samples: 10,
        rate: 44_100,
        channels: 1,
        delaySamples: 1105,
        paddingSamples: 0,
      },
    },
    fonts: {
      bold: {
        url: '/fonts/b.woff2',
        bytes: 4,
        family: 'Nunito',
        weight: '700',
      },
    },
    groups: { boot: ['faces', 'bold'], farm: ['farm'] },
    sizes: { boot: SIZE, farm: SIZE },
  });
  assert.deepEqual(catalog.entries, {
    faces: {
      kind: 'image',
      url: '/arcade/faces.webp',
      bytes: 64,
      w: 30,
      h: 20,
    },
    farm: {
      kind: 'audio',
      url: '/audio/farm.mp3',
      bytes: 9,
      samples: 10,
      rate: 44_100,
      channels: 1,
      delaySamples: 1105,
      paddingSamples: 0,
    },
    bold: {
      kind: 'font',
      url: '/fonts/b.woff2',
      bytes: 4,
      family: 'Nunito',
      weight: '700',
    },
  });
  assert.deepEqual(catalog.groups, { boot: ['faces', 'bold'], farm: ['farm'] });
  assert.equal(catalog.sizes.boot, SIZE);
  assert.equal(Object.isFrozen(catalog.entries), true);
});

void test('defineCatalog refuses an id that two sections list, naming it, since only a hand edit of assets.gen.json can do that', () => {
  assert.throws(
    () =>
      defineCatalog({
        images: { farm: { url: '/art/farm.webp', bytes: 1, w: 1, h: 1 } },
        sounds: {
          farm: {
            url: '/audio/farm.mp3',
            bytes: 1,
            samples: 1,
            rate: 1,
            channels: 1,
            delaySamples: 0,
            paddingSamples: 0,
          },
        },
        fonts: {},
        groups: { farm: ['farm'] },
        sizes: { farm: SIZE },
      }),
    /\[AGENT FIX\]: assets.gen.json lists farm twice, so it was edited by hand/,
  );
});

void test('defineCatalog refuses a group that names an id no section has, naming the group and the id', () => {
  assert.throws(
    () =>
      defineCatalog({
        images: {},
        sounds: {},
        fonts: {},
        groups: { boot: ['ghost'] },
        sizes: { boot: SIZE },
      }),
    /puts ghost, which has no entry, in group boot/,
  );
});

void test('AssetLoader refuses a hand-built catalog whose group names an id without an entry, before any load', () => {
  const broken: Catalog<'ghost', 'boot'> = {
    entries: Object.create(null),
    groups: { boot: ['ghost'] },
    sizes: { boot: SIZE },
  };
  assert.throws(
    () => new AssetLoader(broken, new FakeMedia()),
    /\[AGENT FIX\]: catalog group boot names ghost, which has no entry/,
  );
});
