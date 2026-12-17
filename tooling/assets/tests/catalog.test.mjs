import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CatalogProblems, renderCatalog } from '../catalog.mjs';
import { demoRepo, demoSource, MEDIA } from './support/repo.mjs';
import { webpBytes } from './support/media.mjs';

const FARM_SAMPLES = 20 * 1152;
const COIN_SAMPLES = 8 * 576;

void test('catalog.mjs writes assets.gen.json with every entry measured from its file, frames laid out and ids sorted, and --check then passes', (t) => {
  const repo = demoRepo(t);
  assert.equal(repo.run().status, 0);
  const data = JSON.parse(repo.generated('assets.gen.json'));
  assert.deepEqual(Object.keys(data.images), ['faces', 'pony', 'wordmark']);
  assert.deepEqual(data.images.faces, {
    url: '/arcade/faces.webp',
    bytes: MEDIA['/arcade/faces.webp'].length,
    w: 300,
    h: 200,
    frames: {
      wail: { x: 0, y: 0, w: 100, h: 100 },
      grin: { x: 100, y: 0, w: 100, h: 100 },
      shades: { x: 200, y: 0, w: 100, h: 100 },
      skull: { x: 0, y: 100, w: 100, h: 100 },
    },
  });
  assert.deepEqual(data.images.pony.frames.tail, { x: 40, y: 0, w: 20, h: 30 });
  assert.deepEqual(data.images.wordmark, {
    url: '/arcade/wordmark.avif',
    bytes: MEDIA['/arcade/wordmark.avif'].length,
    w: 640,
    h: 480,
  });
  assert.deepEqual(data.sounds.farm, {
    url: '/audio/farm.mp3',
    bytes: MEDIA['/audio/farm.mp3'].length,
    samples: FARM_SAMPLES - 1576,
    rate: 44_100,
    channels: 2,
    delaySamples: 1105,
    paddingSamples: 471,
  });
  assert.deepEqual(data.fonts.plain, {
    url: '/fonts/plain.woff2',
    bytes: 48,
    family: 'Nunito',
    weight: '400',
  });
  assert.deepEqual(data.groups, demoSource().groups);
  const check = repo.run('--check');
  assert.deepEqual(
    [check.status, check.stdout],
    [0, 'Asset catalog is fresh.\n'],
  );
});

void test('the sizes of each group count 4 bytes a pixel on gpu, encoded pictures on imageCopies, 4 bytes a decoded sample on audio', (t) => {
  const repo = demoRepo(t);
  repo.run();
  const { sizes } = JSON.parse(repo.generated('assets.gen.json'));
  const bytes = (url) => MEDIA[url].length;
  assert.deepEqual(sizes, {
    boot: {
      gpu: 4 * 640 * 480,
      imageCopies: bytes('/arcade/wordmark.avif'),
      audio: 0,
      encodedAudio: 0,
    },
    farm: {
      gpu: 4 * (300 * 200 + 60 * 30),
      imageCopies: bytes('/arcade/faces.webp') + bytes('/art/pony.png'),
      audio: 4 * (2 * FARM_SAMPLES + COIN_SAMPLES),
      encodedAudio: bytes('/audio/farm.mp3') + bytes('/audio/coin.mp3'),
    },
  });
});

void test('catalog.mjs --check fails naming assets.gen.json after an entry is added to assets.json, and passes once rewritten', (t) => {
  const repo = demoRepo(t);
  repo.run();
  const source = demoSource();
  source.images.extra = '/art/pony.png';
  source.groups.boot.push('extra');
  repo.source(source);
  const check = repo.run('--check');
  assert.equal(check.status, 1);
  assert.match(
    check.stderr,
    /\[AGENT FIX\]: games\/demo\/src\/assets\.gen\.json is not what games\/demo\/assets\.json and the files in public\/ make it/,
  );
  assert.doesNotMatch(check.stderr, /assets\.gen\.ts/);
  assert.equal(repo.run().status, 0);
  assert.equal(repo.run('--check').status, 0);
});

void test('catalog.mjs --check fails after an entry and its group place leave assets.json, so the catalog holds no entry the source lacks', (t) => {
  const repo = demoRepo(t);
  repo.run();
  const source = demoSource();
  delete source.sounds.coin;
  source.groups.farm = ['faces', 'pony', 'farm'];
  repo.source(source);
  assert.equal(repo.run('--check').status, 1);
  repo.run();
  assert.deepEqual(
    Object.keys(JSON.parse(repo.generated('assets.gen.json')).sounds),
    ['farm'],
  );
});

void test('catalog.mjs --check fails when a media file in public/ changes under an unchanged assets.json', (t) => {
  const repo = demoRepo(t);
  repo.run();
  repo.put('public/arcade/faces.webp', webpBytes('VP8X', 400, 200));
  const check = repo.run('--check');
  assert.equal(check.status, 1);
  assert.match(check.stderr, /assets\.gen\.json is not what/);
});

void test('catalog.mjs --check fails on a hand-edited assets.gen.json and on a deleted assets.gen.ts, naming each file', (t) => {
  const repo = demoRepo(t);
  repo.run();
  const edited = repo
    .generated('assets.gen.json')
    .replace('"w": 300', '"w": 301');
  writeFileSync(join(repo.game, 'src', 'assets.gen.json'), edited);
  rmSync(join(repo.game, 'src', 'assets.gen.ts'));
  const check = repo.run('--check');
  assert.equal(check.status, 1);
  assert.equal(
    check.stderr.split('\n').filter((line) => line.startsWith('[AGENT FIX]'))
      .length,
    2,
  );
  assert.match(check.stderr, /src\/assets\.gen\.ts is not what/);
});

void test('two runs of catalog.mjs on the same files write the same bytes, so the generated-fresh gate can rerun it', (t) => {
  const repo = demoRepo(t);
  repo.run();
  const first = [
    repo.generated('assets.gen.json'),
    repo.generated('assets.gen.ts'),
  ];
  repo.run();
  assert.deepEqual(
    [repo.generated('assets.gen.json'), repo.generated('assets.gen.ts')],
    first,
  );
});

void test('renderCatalog lists every problem of a source at once as [AGENT FIX] lines, and the CLI exits 1 printing them all', (t) => {
  const repo = demoRepo(t);
  const source = demoSource();
  source.music = {};
  source.images.missing = '/art/gone.webp';
  source.images.farm = '/art/pony.png';
  source.images.pony.frames.wide = [30, 0, 40, 30];
  source.sounds.honk = '/audio/honk.wav';
  source.fonts.bold.weight = 'bold';
  source.groups.boot.push('ghost', 'missing', 'farm', 'honk');
  repo.source(source);
  const problems = (() => {
    try {
      renderCatalog(repo.game);
    } catch (error) {
      if (error instanceof CatalogProblems) return error.problems;
      throw error;
    }
    return [];
  })();
  const expected = [
    /assets\.json has unknown keys music/,
    /sounds\.farm has the id of an entry of images; ids are unique across sections/,
    /sounds\.honk url \/audio\/honk\.wav is not an MP3 file/,
    /fonts\.bold weight "bold" is not a CSS weight/,
    /groups\.boot names ghost, which no section lists/,
    /images\.missing: \/art\/gone\.webp is not a file in public\//,
    /images\.pony: \/art\/pony\.png: frame wide \[30, 0, 40, 30\] reaches past the 60 × 30 px picture/,
  ];
  assert.equal(problems.length, expected.length);
  for (const pattern of expected)
    assert.equal(
      problems.filter((line) => pattern.test(line)).length,
      1,
      String(pattern),
    );
  const cli = repo.run();
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /^Asset catalog refused \(7\):/);
});

void test('catalog.mjs refuses an entry that no group loads, and exits 2 with its usage when the game dir is missing', (t) => {
  const repo = demoRepo(t);
  const source = demoSource();
  source.sounds.stray = '/audio/coin.mp3';
  repo.source(source);
  const run = repo.run();
  assert.equal(run.status, 1);
  assert.match(
    run.stderr,
    /sounds\.stray is in no group, so nothing would load it/,
  );
  const usage = repo.run('extra-dir');
  assert.deepEqual(
    [usage.status, usage.stderr],
    [2, 'Usage: node tooling/assets/catalog.mjs <game dir> [--check]\n'],
  );
});
