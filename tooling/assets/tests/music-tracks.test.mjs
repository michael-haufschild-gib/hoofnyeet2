import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { TRACKS } from '../../../games/fury/src/sim/chart/music.ts';
import { mp3Info } from '../mp3.mjs';

const AUDIO = join(import.meta.dirname, '..', '..', '..', 'public', 'audio');

/** The catalog's reading of one shipped track. */
function track(id) {
  return mp3Info(new Uint8Array(readFileSync(join(AUDIO, `${id}.mp3`))));
}

void test('every Fury music track is 44.1 kHz stereo with the LAME lead of 1105 samples: 576 of encoder delay and the 529 of the decoder', () => {
  const leads = Object.keys(TRACKS).map((id) => [
    id,
    track(id).rate,
    track(id).channels,
    track(id).delaySamples,
  ]);
  assert.deepEqual(
    leads,
    Object.keys(TRACKS).map((id) => [id, 44_100, 2, 1105]),
  );
});

void test('each Fury track pads its last frame by 695 samples past the decoder delay, barn-burner.mp3 by 263, as its LAME tag records', () => {
  const padding = Object.fromEntries(
    Object.keys(TRACKS).map((id) => [id, track(id).paddingSamples]),
  );
  assert.deepEqual(padding, {
    farm: 695,
    candy: 695,
    carnival: 695,
    office: 695,
    moon: 695,
    afterlife: 695,
    'boss-act1': 695,
    'boss-act2': 695,
    'boss-act3': 695,
    'barn-burner': 263,
  });
});

void test('each Fury track holds a whole number of beats at its TRACKS tempo: 30 s loops, and the 42 s title theme', () => {
  const beats = Object.entries(TRACKS).map(([id, bpm]) => {
    const { samples, rate } = track(id);
    return [id, samples / rate, (samples * bpm) / (60 * rate)];
  });
  assert.deepEqual(beats, [
    ['farm', 30, 72],
    ['candy', 30, 80],
    ['carnival', 30, 78],
    ['office', 30, 58],
    ['moon', 30, 62],
    ['afterlife', 30, 54],
    ['boss-act1', 30, 84],
    ['boss-act2', 30, 86],
    ['boss-act3', 30, 87],
    ['barn-burner', 42, 112],
  ]);
});
