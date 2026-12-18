import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import { REALMS, realmArt } from '../src/sim/content/realms';
import { SHEETS } from '../src/sim/content/roster';
import { CAST_PAGES } from '../src/view/players/directory';
import frames from './fixtures/sheet-frames.json';

type Frame = { left: number; top: number; width: number; height: number };

/** The six tour worlds, top to bottom on the touring rail sheet. */
const TOUR_RAILS = ['reef', 'feast', 'jurassic', 'opera', 'gut', 'clock'];
/** The six home worlds, top to bottom below the fans on the fans sheet. */
const HOME_RAILS = ['farm', 'candy', 'carnival', 'office', 'moon', 'afterlife'];

async function checkSeams(
  sheet: string,
  cut: Record<string, Frame>,
  size: [number, number],
  kilobytes: number,
) {
  const path = 'public/arcade/' + sheet + '.webp';
  const { data, info } = await sharp(path)
    .extractChannel(3)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  assert.deepEqual([width, height], size);
  assert.ok((await fs.stat(path)).size < kilobytes * 1024);
  for (const [key, rect] of Object.entries(cut)) {
    let filled = 0;
    for (let y = -2; y < rect.height + 2; y++) {
      for (let x = -2; x < rect.width + 2; x++) {
        const alpha = data[(y + rect.top) * width + x + rect.left] ?? -1;
        if (x < 0 || y < 0 || x >= rect.width || y >= rect.height)
          assert.equal(alpha, 0, key);
        else if (alpha > 140) filled++;
      }
    }
    assert.ok(filled > rect.width * rect.height * 0.25, key);
  }
}

const GRIDS = {
  ...SHEETS,
  mugshots: 192,
  reactions: 192,
  stunts: 160,
  encores: 160,
};

function checkGrid(sheet: keyof typeof GRIDS) {
  return inspectCells(sheet, GRIDS[sheet], 3, 2, 0.25);
}

/** Long, thin props like drumsticks and reins leave more of their cell empty. */
async function inspectCells(
  sheet: string,
  size: number,
  columns: number,
  rows: number,
  minInk: number,
) {
  const atlas = sharp('public/arcade/' + sheet + '.webp');
  const { width, height } = await atlas.metadata();
  for (let cell = 0; cell < columns * rows; cell++) {
    const rect = {
      left: (cell % columns) * size,
      top: Math.floor(cell / columns) * size,
      width: size,
      height: size,
    };
    const pixels = await atlas
      .clone()
      .extract(rect)
      .extractChannel(3)
      .raw()
      .toBuffer();
    const occupied = pixels.filter((alpha) => alpha > 120);
    assert.ok(
      occupied.length > pixels.length * minInk,
      `${sheet} cell ${cell} fills its cell`,
    );
    for (let y = 0; y < rect.height; y++) {
      for (let x = 0; x < rect.width; x++) {
        if (x < 4 || y < 4 || x >= rect.width - 4 || y >= rect.height - 4)
          assert.equal(
            pixels[x + y * rect.width],
            0,
            `${sheet} cell ${cell} at ${x},${y}`,
          );
      }
    }
  }
  return [width, height];
}

void test('the weather sheet keeps its seven parts, frog, herring and bowler among them, apart with transparent seams', async () => {
  assert.deepEqual(Object.keys(frames.weather), [
    'barometer',
    'singed',
    'xray-head',
    'moustache',
    'bowler',
    'frog',
    'herring',
  ]);
  await checkSeams('weather', frames.weather, [1024, 512], 128);
});

void test('the dentures and the eyewitness share one 512 px gnashers sheet with transparent seams', async () => {
  assert.deepEqual(Object.keys(frames.gnashers), [
    'upperPlate',
    'lowerPlate',
    'tongueBed',
    'eyewitness',
  ]);
  await checkSeams('gnashers', frames.gnashers, [512, 512], 90);
});

void test('the singer, gestures, musical note and four moving carriage parts share a 512 px sheet', async () => {
  assert.deepEqual(Object.keys(frames.bandwagon), [
    'soprano',
    'wagonWheel',
    'stocking',
    'buckle',
    'valance',
    'bellows',
    'operaPoint',
    'baton',
    'quaver',
  ]);
  await checkSeams('bandwagon', frames.bandwagon, [512, 512], 90);
});

void test('every world backdrop is an opaque 3:2 picture at most 1536 px wide, the farm under 125 KB', async () => {
  const urls = new Set(REALMS.map((realm) => realmArt(realm.id)));
  assert.equal(urls.size, 12);
  for (const url of urls) {
    assert.match(url, /^\/(art|arcade)\/[a-z-]+\.webp$/);
    const path = 'public' + url;
    const image = await sharp(path).metadata();
    assert.equal(image.hasAlpha, false, url);
    assert.equal(image.width * 2, image.height * 3, url);
    assert.ok(image.width <= 1536, url);
    if (url.includes('borrowed-farm'))
      assert.ok((await fs.stat(path)).size < 125 * 1024);
  }
});

void test('the crew sheet is six 256 px cells on a 768 by 512 grid, each filled and with a clean 4 px gutter', async () => {
  assert.deepEqual(await checkGrid('crew'), [768, 512]);
});

void test('the cargo sheet is six 160 px cells on a 480 by 320 grid, each filled and with a clean 4 px gutter', async () => {
  assert.deepEqual(await checkGrid('cargo'), [480, 320]);
});

void test('each home world has a continuous trackside rail and six cheering fans share one small sheet', async () => {
  const file = 'public/arcade/fans.webp';
  const sheet = sharp(file);
  const { width, height } = await sheet.metadata();
  assert.deepEqual([width, height], [1024, 512]);
  assert.ok((await fs.stat(file)).size < 100 * 1024);
  const entries = Object.entries(frames.fans);
  assert.equal(entries.length, HOME_RAILS.length * 2);
  for (const world of HOME_RAILS) assert.ok(world + 'Rail' in frames.fans);
  for (const [id, frame] of entries) {
    const fan = id.endsWith('Fan');
    const row = sheet.clone().extract(frame);
    const data = await row.extractChannel(3).raw().toBuffer();
    const edge = frame.width * 3;
    assert.equal(data.subarray(0, edge).some(Boolean), false, id);
    assert.equal(data.subarray(-edge).some(Boolean), false, id);
    assert.ok(data.filter((a) => a > 120).length > data.length * 0.15, id);
    if (fan) continue;
    assert.deepEqual([frame.width, frame.height], [1024, 64]);
    for (let y = 0; y < frame.height; y++) {
      const start = y * frame.width;
      const first = data[start] ?? -1;
      const last = data[start + frame.width - 1] ?? -1;
      assert.ok(Math.abs(first - last) <= 1, 'seam on ' + id + ' row ' + y);
    }
  }
});

void test('the six tour rails loop behind the gallop without borrowing neighbouring rows', async () => {
  const packed = await fs.readFile('public/arcade/tour-rails.webp');
  const atlas = sharp(packed);
  const { width, height } = await atlas.metadata();
  assert.ok(packed.length < 48 * 1024);
  assert.deepEqual([width, height], [1024, 64 * TOUR_RAILS.length]);
  const profiles = new Set<string>();
  for (const [index, world] of TOUR_RAILS.entries()) {
    const frame = { left: 0, top: index * 64, width: 1024, height: 64 };
    const row = await atlas
      .clone()
      .extract(frame)
      .extractChannel(3)
      .raw()
      .toBuffer();
    const profile: number[] = [];
    for (let y = 0; y < frame.height; y++) {
      const strip = row.subarray(frame.width * y, frame.width * (y + 1));
      const gap = Math.abs((strip.at(0) ?? -1) - (strip.at(-1) ?? -1));
      assert.ok(gap <= 1, world + ' seam at ' + y);
      const occupied = strip.filter((alpha) => alpha > 120).length;
      profile.push(occupied);
      if (y < 3 || y >= frame.height - 3)
        assert.equal(strip.some(Boolean), false, world);
      if (y < 21)
        assert.ok(occupied < frame.width * 0.3, world + ' obscures faces');
    }
    assert.ok(profile.includes(frame.width), world + ' rail has a gap');
    assert.ok(
      profile.reduce((a, b) => a + b, 0) > row.length * 0.24,
      world + ' rail too thin',
    );
    profiles.add(profile.join(','));
  }
  assert.equal(profiles.size, TOUR_RAILS.length);
});

void test('the title pictures and the crew sheet decode to under 8 MiB and download in under 440 KiB', async () => {
  const resources = ['wordmark-608', 'sundown-960', 'arcade-icons', 'crew'];
  let bytes = 0;
  let decoded = 0;
  for (const name of resources) {
    const path = `public/arcade/${name}.webp`;
    const meta = await sharp(path).metadata();
    assert.equal(meta.hasAlpha, !name.startsWith('sundown'), name);
    decoded += meta.width * meta.height * 4;
    bytes += (await fs.stat(path)).size;
  }
  assert.ok(decoded < 8 * 1024 * 1024, `${decoded} decoded title bytes`);
  assert.ok(bytes < 440 * 1024, `${bytes} compressed title bytes`);
});

void test("every world's finishing boot meets the ground on the same line with no crop bleed", async () => {
  for (const { id: world } of REALMS) {
    const path = 'public/arcade/stomp-' + world + '.webp';
    const { data, info } = await sharp(path)
      .extractChannel(3)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height } = info;
    assert.equal(width, height);
    const sole = (height * 31) / 32;
    const rows = Array.from({ length: height }, (_, row) =>
      data.subarray(row * width, (row + 1) * width),
    );
    assert.equal(
      rows.some((row) => row[0] || row[width - 1]),
      false,
      world,
    );
    const last = rows.map((row) => row.some((a) => a > 128)).lastIndexOf(true);
    assert.ok(last >= sole - 4 && last < sole, world + ' sole at ' + last);
    assert.ok(
      rows.slice(sole + 2).every((row) => row.every((a) => !a)),
      world,
    );
    assert.ok((await fs.stat(path)).size < 72 * 1024, world);
  }
});

void test('each pony coat has four distinct curtain calls with clean, transparent edges', async () => {
  const portraits = new Set<string>();
  for (const star of [
    'curtain',
    'curtain-pistachio',
    'curtain-bubblegum',
    'curtain-midnight',
  ]) {
    for (const mood of ['dizzy', 'cool', 'cup', 'doughnut']) {
      const file = 'public/arcade/' + star + '-' + mood + '.webp';
      const { data, info } = await sharp(file)
        .extractChannel(3)
        .raw()
        .toBuffer({ resolveWithObject: true });
      assert.deepEqual([info.width, info.height], [512, 512], file);
      let filled = 0,
        leaks = 0;
      data.forEach((alpha, i) => {
        const x = i % 512,
          y = Math.floor(i / 512);
        if (alpha > 135) filled++;
        if ((x < 10 || x > 501 || y < 10 || y > 501) && alpha > 8) leaks++;
      });
      assert.equal(leaks, 0, file);
      assert.ok(filled > 58000, file);
      assert.ok((await fs.stat(file)).size < 88 * 1024, file);
      portraits.add(data.toString('base64'));
    }
  }
  assert.equal(portraits.size, 16);
});

void test('the two extra sheets of pony faces and twelve special props keep a four-pixel transparent rim', async () => {
  assert.deepEqual(await checkGrid('mugshots'), [576, 384]);
  assert.deepEqual(await checkGrid('reactions'), [576, 384]);
  assert.deepEqual(await checkGrid('stunts'), [480, 320]);
  assert.deepEqual(await checkGrid('encores'), [480, 320]);
});

void test('the flying banks and sideshow prizes fill two clean grids under 100 KiB each', async () => {
  for (const name of ['flying-pigs', 'skill-acts'] as const) {
    assert.deepEqual(await checkGrid(name), [576, 384]);
    assert.ok((await fs.stat('public/arcade/' + name + '.webp')).size < 102400);
  }
});

void test('all moving props and prizes have four clear pixels around every joint', async () => {
  for (const sheet of [
    'cast/tongues',
    'cast/spares',
    'cast/workshop',
    'cast/forelock',
    'cast/aftershock',
    'cast/shitstorm',
    'cast/bunker',
    'cast/trojan',
    'cast/napalm',
    'cast/bovine',
    'cast/runaway',
    'cast/gavel',
    'cast/cluck',
  ]) {
    assert.deepEqual(await inspectCells(sheet, 144, 4, 3, 0.04), [576, 432]);
    assert.ok(
      (await fs.stat('public/arcade/' + sheet + '.webp')).size < 112 * 1024,
    );
  }
});

void test('the nuclear cloud keeps a clear rim on all four frames within one 944 pixel sheet', async () => {
  assert.deepEqual(
    await inspectCells('cast/fallout', 472, 2, 2, 0.16),
    [944, 944],
  );
});

void test('the cast shares twelve padded body parts per page at less than 124 KiB per three actors', async () => {
  for (const [page] of CAST_PAGES) {
    assert.deepEqual(
      await inspectCells('cast/' + page, 144, 4, 3, 0.04),
      [576, 432],
    );
    assert.ok(
      (await fs.stat('public/arcade/cast/' + page + '.webp')).size < 124 * 1024,
      page,
    );
  }
});

void test('all 42 local performers and their loose props have six distinct cells per page with four clear pixels around them', async () => {
  const troupe = [
    'bearers',
    'carried',
    'pals',
    'pals2',
    'springs',
    'sprung',
    'bellows',
  ] as const;
  for (const page of troupe) {
    assert.deepEqual(await checkGrid(page), [576, 384]);
    assert.ok(
      (await fs.stat('public/arcade/' + page + '.webp')).size < 100 * 1024,
    );
  }
});
