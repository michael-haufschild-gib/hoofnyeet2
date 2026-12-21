import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import test from 'node:test';
import { AssetLoader } from '../../../../packages/assets/src/index';
import { FakeMedia, fakePicture } from '../../../../packages/testkit/src/index';
import { catalog } from '../../src/assets.gen';
import { FURY_CATALOG } from '../../src/media';
import { openingSounds } from '../../src/audio/stream';
import { createFury } from '../../src/sim/sim';
import { commonPictures } from '../../src/view/pictures';

const TORSO = '/art/sprites/torso.webp';
const KICK = '/audio/kick.mp3';

void test('the measured opening follows the body and impact files that Farm and an overtime title will reserve', () => {
  const { groups, sizes } = FURY_CATALOG;
  assert.equal(groups.pony.length, 20);
  assert.equal(groups.contact.length, 24);
  assert.deepEqual(groups.title, [
    '/audio/barn-burner.mp3',
    '/audio/hay-bubble.mp3',
  ]);
  for (const group of ['contact', 'title', 'pony'] as const) {
    const bytes = groups[group].reduce(
      (n, url) => n + statSync('public' + url).size,
      0,
    );
    assert.equal(sizes[group].imageCopies + sizes[group].encodedAudio, bytes);
  }
  const { checkpoint } = createFury({ seed: 11 });
  for (const stop of [0, 8, 39, 119, 199]) {
    const state = createFury({ seed: 11, resume: { ...checkpoint, stop } });
    const clips = openingSounds(state).map((id) => '/audio/' + id + '.mp3');
    const images = commonPictures(state);
    assert.deepEqual(
      clips.filter((url) => groups.contact.includes(url)),
      stop === 0
        ? groups.contact.filter((url) => url !== '/audio/boing.mp3')
        : groups.contact,
    );
    assert.deepEqual(images.slice(0, groups.pony.length), groups.pony);
  }
});

void test('a loose title request and its measured group transfer the same file and decoded bitmap through Play and release', async () => {
  const media = new FakeMedia();
  for (const id of [...catalog.groups.pony, ...catalog.groups.contact]) {
    const entry = catalog.entries[id];
    media.route(
      entry.url,
      entry.kind === 'image'
        ? fakePicture(entry.w, entry.h, entry.bytes)
        : new Uint8Array(entry.bytes),
    );
  }
  const files = new AssetLoader(FURY_CATALOG, media);
  const title = new AbortController();
  const fight = new AbortController();
  const intent = { owner: title, signal: title.signal };
  const claim = { owner: fight, signal: fight.signal };
  await Promise.all([
    files.loadFile(TORSO, 'image', intent),
    files.loadFile(KICK, 'audio', intent),
  ]);
  const torso = files.bitmap(TORSO);
  const kick = files.encoded(KICK);
  const held = Promise.all([
    files.load('pony', claim),
    files.load('contact', claim),
  ]);
  files.release(title);
  assert.deepEqual(
    (await held).map((r) => r.outcome),
    ['loaded', 'loaded'],
  );
  assert.equal(media.requested(TORSO), 1);
  assert.equal(media.requested(KICK), 1);
  assert.equal(files.bitmap(TORSO), torso);
  assert.equal(files.encoded(KICK), kick);
  assert.equal(files.cpuBytesOf('audio'), catalog.sizes.contact.encodedAudio);
  assert.equal(
    files.cpuBytesOf('image'),
    catalog.sizes.pony.imageCopies + catalog.sizes.pony.gpu,
  );
  files.release(fight);
  assert.equal(files.cpuBytes, 0);
  assert.equal(torso?.width, 0);
});

void test('the catalog retains the title CSS coverage when a font has to be registered again', () => {
  for (const [name, range] of [
    ['regular', '400 500'],
    ['semibold', '600 800'],
    ['bold', '900 1000'],
  ] as const) {
    const face = FURY_CATALOG.entries[name];
    assert.ok(face && face.kind === 'font');
    assert.equal(face.weight, range);
    assert.equal(face.bytes, statSync('public' + face.url).size);
  }
});
