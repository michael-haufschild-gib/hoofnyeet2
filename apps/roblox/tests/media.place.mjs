import { compareText } from '../../../tooling/portable/source.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pack } from '../scripts/media/pixels.mjs';
import { artwork, validate, audio } from '../scripts/media/media.mjs';
import { join } from 'node:path';
import { home, json } from '../scripts/sources.mjs';

void test('original cast and stage artwork resolve a checked source rectangle before packing', async () => {
  const data = await artwork();
  assert.equal(data.actors.length, 356);
  assert.equal(data.stages.length, 36);
  assert.equal(data.scrap.length, 48);
  assert.equal(data.pony.length, 24);
  assert.deepEqual(
    data.pony
      .slice(6, 9)
      .map(({ id }) => id)
      .sort(compareText),
    ['faces/grin', 'faces/smirk', 'faces/wink'],
  );
  assert.equal(data.moves.length, 144);
  assert.equal(data.moves[0].path, '/arcade/cast/stunt-court.webp');
  assert.equal(data.moves[131].path, '/arcade/cast/gunner.webp');
  assert.equal(data.stages[0].path, '/arcade/borrowed-farm-sky.webp');
  assert.equal(data.stages.at(-1).path, '/arcade/places/place-36.webp');
  const real = await pack(data.scrap.slice(0, 6), 172, 3, false);
  assert.equal(real.width, 516);
  assert.equal(real.height, 344);
  assert.equal(real.cells[5].y, 172);
  const changed = { ...data.scrap[0], rect: [999, 999, 124, 124] };
  await assert.rejects(pack([changed], 172, 1, false), /bounds/);
});

void test('an unapproved cloud asset or changed crop cannot enter a release', () => {
  const manifest = json(join(home, 'work/media.json'));
  const hosted = structuredClone(manifest);
  hosted.pages[0].assetId = 123;
  assert.throws(() => validate(hosted), /unexpected cloud asset/);
  const released = structuredClone(manifest);
  released.audio[0].revision = 'published';
  assert.throws(() => validate(released), /unexpected cloud asset/);
  validate(manifest);
  const changed = structuredClone(manifest);
  changed.pages[0].cells[0].w = 20000;
  assert.throws(() => validate(changed), /bounds/);
});

void test('the audio catalogue keeps the real count-in and title duration', async () => {
  const tracks = audio();
  assert.equal(tracks.length, 167);
  assert.equal(tracks.find((t) => t.id === 'afterlife').origin, 5);
  assert.equal(tracks.find((t) => t.id === 'barn-burner').seconds, 42);
  assert.equal(tracks.find((t) => t.id === 'farm').bpm, 144);
});
