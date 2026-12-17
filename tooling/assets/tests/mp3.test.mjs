import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { DECODER_DELAY, mp3Info } from '../mp3.mjs';
import { concat, mp3Bytes } from './support/media.mjs';

const PUBLIC = join(import.meta.dirname, '..', '..', '..', 'public');

void test('mp3Info of an MPEG-1 stereo file with an Info frame and LAME tag counts the music, the delay and the padding', () => {
  const info = mp3Info(mp3Bytes({ frames: 10, delay: 576, padding: 1000 }));
  assert.deepEqual(info, {
    rate: 44_100,
    channels: 2,
    samples: 10 * 1152 - 576 - 1000,
    delaySamples: 576 + DECODER_DELAY,
    paddingSamples: 1000 - DECODER_DELAY,
    frames: 10,
    encoder: 'LAME3.100',
  });
});

void test('mp3Info of an MPEG-2 mono file with an FFmpeg Lavc tag reads 576 samples a frame at 22050 Hz', () => {
  const bytes = mp3Bytes({
    mpeg: 2,
    rate: 22_050,
    channels: 1,
    kbps: 64,
    frames: 25,
    encoder: 'Lavc58.13',
    delay: 576,
    padding: 594,
  });
  const { rate, channels, samples, delaySamples, paddingSamples } =
    mp3Info(bytes);
  assert.deepEqual(
    [rate, channels, samples, delaySamples, paddingSamples],
    [22_050, 1, 25 * 576 - 1170, 1105, 65],
  );
});

void test('mp3Info skips an ID3v2 tag before the first frame and stops at an ID3v1 tag after the last', () => {
  const trailer = concat('TAG', new Uint8Array(125));
  const info = mp3Info(
    mp3Bytes({ id3Bytes: 300, trailer, frames: 7, delay: 576, padding: 600 }),
  );
  assert.deepEqual([info.frames, info.samples], [7, 7 * 1152 - 1176]);
});

void test('mp3Info of an encoder padding below the decoder delay keeps the padding at 0 and the music within the decoded samples', () => {
  const info = mp3Info(mp3Bytes({ frames: 4, delay: 576, padding: 100 }));
  assert.deepEqual(
    [info.delaySamples, info.paddingSamples, info.samples],
    [1105, 0, 4 * 1152 - 1105],
  );
});

void test('mp3Info of a file without a Xing tag, or with one but no LAME tag, counts every decoded sample as music', () => {
  const bare = mp3Info(mp3Bytes({ tag: null, frames: 6 }));
  assert.deepEqual(
    [
      bare.frames,
      bare.samples,
      bare.delaySamples,
      bare.paddingSamples,
      bare.encoder,
    ],
    [6, 6912, 0, 0, null],
  );
  const xing = mp3Info(mp3Bytes({ tag: 'Xing', encoder: null, frames: 6 }));
  assert.deepEqual(
    [xing.frames, xing.samples, xing.delaySamples, xing.encoder],
    [6, 6912, 0, null],
  );
});

void test('mp3Info refuses a file whose Xing tag counts more frames than it holds, and bytes that hold no MP3 frame', () => {
  assert.throws(
    () => mp3Info(mp3Bytes({ frames: 9, countInTag: 10 })),
    /its Xing tag counts 10 frames, but it holds 9/,
  );
  assert.throws(
    () => mp3Info(new Uint8Array(4096)),
    /no MPEG layer III frame starts it/,
  );
});

void test('mp3Info of the shipped sound effects coin.mp3 and kick.mp3 matches their tags: 22050 Hz mono with the 1105-sample lead', () => {
  const coin = mp3Info(
    new Uint8Array(readFileSync(join(PUBLIC, 'audio', 'coin.mp3'))),
  );
  const kick = mp3Info(
    new Uint8Array(readFileSync(join(PUBLIC, 'audio', 'kick.mp3'))),
  );
  assert.deepEqual(
    [
      coin.rate,
      coin.channels,
      coin.frames,
      coin.delaySamples,
      coin.paddingSamples,
      coin.samples,
    ],
    [22_050, 1, 25, 1105, 65, 13_230],
  );
  assert.deepEqual(
    [kick.frames, kick.paddingSamples, kick.samples],
    [27, 114, 14_333],
  );
});
