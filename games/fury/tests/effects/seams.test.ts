import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import frames from '../fixtures/sheet-frames.json';

type Frame = { left: number; top: number; width: number; height: number };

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
