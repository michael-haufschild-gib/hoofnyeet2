import assert from 'node:assert/strict';
import test from 'node:test';
import { profileFiles } from '../fury/files.mjs';

void test('transfer counts paid bodies, cache and one picture upload across two consumers', () => {
  const data = {
    marks: { app: 1, title: 2, start: 3, play: 4, control0Presented: 8 },
    rows: [],
    resources: [
      ['/assets/app-12345678.js', 0, 2, 340, 40, 130, 'script'],
      ['/farm.webp?v=2', 2, 4, 350, 50, 50, 'img'],
      ['/farm.webp?v=2', 5, 7, 0, 50, 50, 'fetch'],
      ['/assets/app-12345678.js', 6, 7, 300, 40, 130, 'script', 304],
      ['/late.mp3', 6, 9, 360, 60, 60, 'fetch'],
    ],
    assets: [
      ['decode', '/farm.webp', 6, 7],
      ['upload', '/farm.webp', 7, 7.5],
      ['read', '/farm.webp', 7.8],
    ],
  };
  const { album, assets, entries } = profileFiles(data, [
    { name: '/assets/app-HHHH_1-2.js', wire: 30 },
    { name: '/farm.webp', wire: 50 },
  ]);
  assert.equal(album.firstCode.inFlight, 1);
  assert.equal(album.press.body, 40);
  assert.equal(album.play.body, 90);
  assert.equal(album.control.body, 90);
  assert.equal(album.control.transferSize, 990);
  assert.equal(album.control.shippingBody, 80);
  assert.equal(album.control.sizes.code.shippingBody, 30);
  assert.equal(album.control.sizes.image.firstUse, 1);
  assert.equal(album.control.sizes.image.decodedFiles, 1);
  assert.equal(album.control.sizes.image.uploadedFiles, 1);
  assert.equal(album.play.sizes.image.uploadedFiles, 0);
  assert.equal(album.control.cachedBody, 90);
  assert.equal(album.control.inFlight, 1);
  assert.equal(entries[1].url, '/farm.webp?v=2');
  assert.equal(assets.length, 1);
  assert.equal(assets[0].uploads, 1);
  assert.equal(assets[0].decodedAt, 7);
});

void test('an ended transfer with no success status counts its paid bytes without inventing a whole song', () => {
  const name = '/audio/barn-burner.mp3';
  const data = {
    marks: { title: 2, play: 4, control0Presented: 7 },
    rows: [],
    resources: [
      [name, 1, 3, 300, 0, 0, 'fetch', 0],
      [name, 3, 4, 0, 0, 0, 'fetch', 0],
      [name, 4, 5, 653, 353, 353, 'fetch', 0],
      [name, 5, 6, 673257, 672957, 672957, 'fetch', 0],
      [name, 6, 7, 673257, 672957, 672957, 'fetch', 200],
    ],
    assets: [],
  };
  const { album, entries } = profileFiles(data, [{ name, wire: 672957 }]);
  assert.equal(album.title.inFlight, 1);
  assert.equal(album.title.unconfirmed, 0);
  assert.equal(album.play.unconfirmed, 2);
  assert.equal(album.play.shippingBody, 0);
  assert.equal(entries[1].cached, false);
  assert.equal(album.control.sizes.audio.complete, 1);
  assert.equal(album.control.unconfirmed, 4);
  assert.equal(album.control.unconfirmedBody, 673310);
  assert.equal(album.control.shippingBody, 1346267);
  assert.equal(album.control.body, 1346267);
  assert.equal(album.control.transferSize, 1347467);
});

void test('a revalidated script stays a cache hit while a failed response keeps its error bytes', () => {
  const url = '/assets/app.js';
  const { album } = profileFiles(
    {
      marks: { title: 6 },
      rows: [],
      resources: [
        [url, 1, 2, 300, 1000, 3000, 'script', 304],
        [url, 2, 3, 356, 56, 88, 'script', 500],
        [url, 3, 4, 0, 1000, 3000, 'script', 200],
        [url, 4, 5, 339, 39, 60, 'script', null],
      ],
      assets: [],
    },
    [{ name: url, wire: 1000 }],
  );
  assert.equal(album.title.sizes.code.complete, 3);
  assert.equal(album.title.sizes.code.unconfirmed, 1);
  assert.equal(album.title.sizes.code.unconfirmedBody, 56);
  assert.equal(album.title.shippingBody, 1056);
  assert.equal(album.title.cachedBody, 2000);
});

void test('an ambiguous shipping chunk leaves the projection unknown and names the private file', () => {
  const name = '/assets/world-xxxxxxxx.js';
  const data = {
    marks: { title: 5 },
    rows: [],
    resources: [[name, 1, 4, 340, 40, 130, 'script']],
    assets: [],
  };
  const inventory = ['11111111', '22222222'].map((h) => ({
    name: '/assets/world-' + h + '.js',
    wire: 25,
  }));
  const { title } = profileFiles(data, inventory).album;
  assert.equal(title.sizes.code.body, 40);
  assert.equal(title.sizes.code.shippingBody, null);
  assert.equal(title.shippingBody, null);
  assert.deepEqual(title.unmatched, [name]);
});

void test('a bundled music range projects only the part the player read', () => {
  const url = '/audio/barn-burner.mp3';
  const { album } = profileFiles(
    {
      marks: { play: 3 },
      rows: [],
      resources: [[url, 1, 2, 1324, 1024, 1024, 'fetch', 206]],
      assets: [],
    },
    [{ name: url, wire: 672957 }],
  );
  assert.equal(album.play.complete, 1);
  assert.equal(album.play.unconfirmed, 0);
  assert.equal(album.play.shippingBody, 1024);
});

void test('a title song abandoned after its success header never bills the whole mp3 on a warm launch', () => {
  const name = '/audio/barn-burner.mp3';
  const status = 200;
  const { album, entries } = profileFiles(
    {
      marks: { title: 250 },
      rows: [],
      resources: [
        [name, 134, 208, 300, 0, 0, 'fetch', status],
        [name, 210, 240, 300, 672957, 672957, 'fetch', status],
      ],
      assets: [],
    },
    [{ name, wire: 672957 }],
  );
  assert.equal(entries[0].status, status);
  assert.equal(entries[0].unconfirmed, true);
  assert.equal(entries[1].cached, true);
  assert.equal(album.title.unconfirmed, 1);
  assert.equal(album.title.transferSize, 600);
  assert.equal(album.title.shippingBody, 0);
  assert.equal(album.title.cachedBody, 672957);
  assert.equal(album.title.complete, 1);
});
