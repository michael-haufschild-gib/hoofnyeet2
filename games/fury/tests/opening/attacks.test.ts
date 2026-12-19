import assert from 'node:assert/strict';
import test from 'node:test';
import type { AudioId } from '../../src/audio/ids';
import { soundHall } from './sound-room';

const CUTS: AudioId[] = [
  'smacker',
  'cowchoir',
  'truffle-snort',
  'little-dribblers',
  'gobble-shot',
  'hay-bubble',
  'up-yours',
  'royal-flush',
  'fury-clincher',
  'stool-dragon',
];

void test('an MP3 cut mid-wave loses its leading step once at decode, including on a device-rate fallback', async (t) => {
  const { context, engine, audio, requests } = await soundHall(t);
  for (const rate of [22050, 48000]) {
    context.decodeAudioData = async () => {
      const clip = context.createBuffer(2, rate, rate);
      clip.getChannelData(0).fill(-0.164);
      clip.getChannelData(1).fill(0.25);
      return clip;
    };
    const ids = rate === 22050 ? CUTS.slice(0, 5) : CUTS.slice(5);
    await audio.load(ids);
    for (const id of ids) {
      const clip = engine.sounds.buffer(id);
      if (!clip) assert.fail('Missing decoded recording ' + id);
      assert.equal(clip.sampleRate, rate);
      for (const ch of [0, 1]) {
        const pcm = clip.getChannelData(ch);
        const full = Math.fround(ch === 0 ? -0.164 : 0.25);
        assert.equal(pcm[0], 0);
        const next = (pcm[1] ?? 0) / full;
        assert.ok(next > 0 && next < 0.1);
        assert.equal(pcm[Math.floor(rate / 1000)], full);
        assert.equal(pcm.at(-1), 0);
      }
      const start = clip.getChannelData(0).slice(0, 48);
      await audio.load([id]);
      assert.deepEqual(clip.getChannelData(0).slice(0, 48), start);
    }
  }
  assert.equal(requests.length, CUTS.length);
});

void test('kick, blade, coin, music and other clean recordings keep their original first sample', async (t) => {
  const { context, engine, audio } = await soundHall(t);
  const ids: AudioId[] = [
    'kick',
    'meat-spin',
    'splat',
    'coin',
    'money-shot',
    'farm',
    'plush-swing',
  ];
  context.decodeAudioData = async () => {
    const clip = context.createBuffer(1, 4096, 22050);
    clip.getChannelData(0).set([0.15712, 0.0157, -0.08149]);
    return clip;
  };
  await audio.load(ids);
  for (const id of ids) {
    const clip = engine.sounds.buffer(id);
    assert.deepEqual(
      clip?.getChannelData(0).slice(0, 3),
      new Float32Array([0.15712, 0.0157, -0.08149]),
    );
  }
});
