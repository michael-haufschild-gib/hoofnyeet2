import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type MusicMeta,
  musicLead,
  planMusic,
  wrapLoop,
} from '../src/index.ts';
import { us } from './support/rig.ts';

/** farm.mp3 as the catalog measured it: 30 s at 44.1 kHz behind a 1105-sample delay (576 of the encoder, 529 of the decoder). */
const farm: MusicMeta<'farm'> = {
  sound: 'farm',
  samples: 1_323_000,
  rate: 44_100,
  delaySamples: 1105,
  paddingSamples: 695,
};
const gaplessS = 1_323_000 / 44_100;
const blindS = (1105 + 1_323_000 + 695) / 44_100;
/** The encoder delay WebKit's tag-blind decode puts before the music: delaySamples less the decoder's own 529. */
const leadS = 576 / 44_100;
/** Context time is sim time plus 10 s. */
const device = (simS: number) => simS + 10;

void test('musicLead is 0 for a decode as long as the music alone (the LAME tag honoured) and the encoder delay for a tag-blind decode, in seconds at any context rate', () => {
  assert.equal(musicLead(farm, gaplessS), 0);
  assert.equal(musicLead(farm, blindS), leadS);
  assert.equal(musicLead(farm, 1_440_000 / 48_000), 0);
  assert.equal(musicLead(farm, Math.round(blindS * 48_000) / 48_000), leadS);
});

void test('musicLead of a file without a LAME tag (no delay, no padding) is 0 whatever the decode', () => {
  const bare = { ...farm, delaySamples: 0, paddingSamples: 0 };
  assert.deepEqual([musicLead(bare, gaplessS), musicLead(bare, 30.01)], [0, 0]);
});

void test('wrapLoop leaves an offset before the loop end alone and brings one past it back by whole loops', () => {
  assert.equal(wrapLoop(0.01, [0.025, 30.025]), 0.01);
  assert.equal(wrapLoop(29.5, [0.025, 30.025]), 29.5);
  assert.equal(us(wrapLoop(30.025, [0.025, 30.025])), 25_000);
  assert.equal(us(wrapLoop(70.525, [0.025, 30.025])), 10_525_000);
});

void test('planMusic before its start begins the buffer lead / rate early, so beat 1 is heard at sim zero, looping over the music alone at the rate given', () => {
  const plan = planMusic(farm, {
    rate: 1.2,
    zeroS: 2,
    nowS: 0,
    decodedS: blindS,
    device,
  });
  assert.deepEqual(plan, {
    sound: 'farm',
    cue: 'music',
    key: 'farm@2',
    whenS: 12 - leadS / 1.2,
    offsetS: 0,
    bus: 'music',
    gain: 1,
    rate: 1.2,
    loop: [leadS, leadS + gaplessS],
    priority: 3,
  });
  const gapless = planMusic(farm, {
    rate: 1,
    zeroS: 2,
    nowS: 0,
    decodedS: gaplessS,
    device,
  });
  assert.equal(gapless.whenS, 12);
  assert.deepEqual(gapless.loop, [0, gaplessS]);
});

void test('planMusic joined late starts at the sim time heard now, as far into the music as it has got, wrapped into the loop', () => {
  const second = planMusic(farm, {
    rate: 1,
    zeroS: 2,
    nowS: 42,
    decodedS: blindS,
    device,
  });
  assert.equal(second.whenS, 52);
  assert.equal(us(second.offsetS), us(leadS + 10));
  const fast = planMusic(farm, {
    rate: 1.2,
    zeroS: 0,
    nowS: 5,
    decodedS: gaplessS,
    device,
  });
  assert.equal(fast.whenS, 15);
  assert.equal(us(fast.offsetS), 6_000_000);
  const inLead = planMusic(farm, {
    rate: 1,
    zeroS: 2,
    nowS: 2 - leadS / 2,
    decodedS: blindS,
    device,
  });
  assert.equal(us(inLead.offsetS), us(leadS / 2));
});

void test('planMusic keys a track by sound and sim zero: the same cue planned again has the same key, a new zero a new one', () => {
  const timing = { rate: 1, nowS: 0, decodedS: gaplessS, device };
  assert.equal(planMusic(farm, { ...timing, zeroS: 2 }).key, 'farm@2');
  assert.equal(
    planMusic(farm, { ...timing, zeroS: 2, nowS: 1 }).key,
    planMusic(farm, { ...timing, zeroS: 2 }).key,
  );
  assert.equal(planMusic(farm, { ...timing, zeroS: 32.5 }).key, 'farm@32.5');
});

void test('a five second count-in is skipped on the first beat, every repeat and a fast late join under either decoder', () => {
  const song = { ...farm, startSample: 220_500 };
  for (const decodedS of [gaplessS, blindS]) {
    const timing = { rate: 1.25, zeroS: 2, nowS: 0, decodedS, device };
    const lead = decodedS === blindS ? leadS : 0;
    const play = planMusic(song, timing);
    assert.deepEqual(play.loop, [lead + 5, lead + 30]);
    assert.equal(play.whenS, 12);
    assert.equal(play.offsetS, lead + 5);
    const late = planMusic(song, { ...timing, nowS: 45 });
    assert.equal(late.whenS, 55);
    assert.equal(us(late.offsetS), us(lead + 8.75));
  }
});

void test('a count-in outside the recording cannot create a backwards or zero-length loop', () => {
  const timing = { rate: 1, zeroS: 0, nowS: 0, decodedS: gaplessS, device };
  for (const startSample of [-1, 0.5, farm.samples, farm.samples + 1])
    assert.throws(
      () => planMusic({ ...farm, startSample }, timing),
      RangeError,
    );
});
