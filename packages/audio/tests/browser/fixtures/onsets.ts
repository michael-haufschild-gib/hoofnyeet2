import {
  AssetLoader,
  decodableCopy,
  defineCatalog,
  webMedia,
} from '@kiln/assets';
import { createBudget, DEVICE_BUDGETS } from '@kiln/core';
import type { FixtureMount } from '../../../../testkit/src/index.ts';
import {
  Applier,
  chainLatency,
  type MixBuffer,
  Mixer,
  type MusicMeta,
  musicLead,
  planMusic,
  SoundBank,
} from '../../../src/index.ts';
import { bladeReleases, silentSong } from '../releases.ts';

/** The context rate every render runs at. */
const RATE = 48_000;
const NONE = { gpu: 0, imageCopies: 0, audio: 0, encodedAudio: 0 };
const VOICES = { music: 2, sfx: 8, ui: 2 } as const;

/** Shipped MP3s as the catalog generator measured them: a track every engine decodes gapless, and a clip WebKit decodes tag-blind. */
const catalog = defineCatalog({
  images: {},
  sounds: {
    blades: {
      url: '/audio/meat-spin.mp3',
      bytes: 11_327,
      samples: 29_106,
      rate: 22_050,
      channels: 1,
      delaySamples: 1105,
      paddingSamples: 317,
    },
    farm: {
      url: '/audio/farm.mp3',
      bytes: 360_847,
      samples: 1_323_000,
      rate: 44_100,
      channels: 2,
      delaySamples: 1105,
      paddingSamples: 695,
    },
    coin: {
      url: '/audio/coin.mp3',
      bytes: 5477,
      samples: 13_230,
      rate: 22_050,
      channels: 1,
      delaySamples: 1105,
      paddingSamples: 65,
    },
  },
  fonts: {},
  groups: { tracks: ['farm', 'coin'], blades: ['blades'] },
  sizes: { tracks: NONE, blades: NONE },
});

type Track = 'farm' | 'coin';

/** A short loop with the shape of a Fury track (a 1105-sample delay, 695 of padding at 44.1 kHz), a click on the first frame of its music. */
const CLICK: MusicMeta<'click'> = {
  sound: 'click',
  samples: 22_050,
  rate: 44_100,
  delaySamples: 1105,
  paddingSamples: 695,
};

/** The first time in the recording reaching a tenth of the first second's peak. */
function onsetS(data: Float32Array, sampleRate: number): number {
  let peak = 0;
  for (let i = 0; i < Math.min(data.length, sampleRate); i += 1)
    peak = Math.max(peak, Math.abs(data[i] ?? 0));
  for (let i = 0; i < data.length; i += 1)
    if (Math.abs(data[i] ?? 0) >= peak / 10) return i / sampleRate;
  return Number.NaN;
}

/** `data` at fractional frame `at`, linearly interpolated. */
function sampleAt(data: Float32Array, at: number): number {
  const i = Math.floor(at);
  const f = at - i;
  return (data[i] ?? 0) * (1 - f) + (data[i + 1] ?? 0) * f;
}

/**
 * The lag in frames, within 5 ms either way and refined between frames,
 * at which `out` from frame `heard` best matches `source` from frame
 * `from` played at `rate`: 50 ms of signal, compared by correlation, so the
 * compressor's level changes do not move it.
 */
function lagFrames(
  out: Float32Array,
  heard: number,
  source: Float32Array,
  from: number,
  rate: number,
): number {
  const span = 0.05 * RATE;
  const reach = Math.round(0.005 * RATE);
  const score = (lag: number) => {
    let sum = 0;
    for (let k = 0; k < span; k += 1)
      sum += sampleAt(out, heard + lag + k) * sampleAt(source, from + k * rate);
    return sum;
  };
  let best = -reach;
  let bestScore = score(best);
  for (let lag = -reach + 1; lag <= reach; lag += 1) {
    const s = score(lag);
    if (s > bestScore) [best, bestScore] = [lag, s];
  }
  const before = score(best - 1);
  const after = score(best + 1);
  const bend = before - 2 * bestScore + after;
  return bend < 0 ? best + (before - after) / (2 * bend) : best;
}

/**
 * How far each click expected at `frames` was heard from there, in frames:
 * the centroid of |x| around the loudest sample within 64 frames of it, or
 * NaN when nothing a tenth as loud as the loudest click is there.
 */
function clickErrors(data: Float32Array, frames: readonly number[]): number[] {
  let peak = 0;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  return frames.map((frame) => {
    const from = Math.max(0, Math.floor(frame) - 64);
    let at = from;
    for (let i = from; i <= frame + 64 && i < data.length; i += 1)
      if (Math.abs(data[i] ?? 0) > Math.abs(data[at] ?? 0)) at = i;
    if (Math.abs(data[at] ?? 0) < peak / 10) return Number.NaN;
    let weight = 0;
    let moment = 0;
    for (let i = at - 3; i <= at + 3; i += 1) {
      const w = Math.abs(data[i] ?? 0);
      weight += w;
      moment += w * i;
    }
    return moment / weight - frame;
  });
}

/** The chain delay at 48 kHz on this engine, as the AudioEngine measures it. */
const latency = chainLatency(RATE);

/** A mixer and applier on an offline context `seconds` long, playing `buffers`, the chain delay made good as the engine does. */
async function offline(
  seconds: number,
  buffers: (sound: string) => MixBuffer | null,
) {
  const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const mixer = new Mixer(context);
  mixer.latencyS = await latency;
  const applier = new Applier(context, mixer, buffers, VOICES);
  return { context, applier, latencyS: mixer.latencyS };
}

/** Seconds before the music in the click loop's tag-blind decode: its encoder delay, as WebKit decodes. */
const CLICK_LEAD_S = 576 / 44_100;

/**
 * Frames into the music the click sits: clear of the seam itself, where
 * WebKit interpolates the first frame after a wrap against the frame
 * before loopStart.
 */
const CLICK_AT = Math.ceil(CLICK_LEAD_S * RATE) + 8;

/** The click loop's buffer on `context`, decoded tag-blind: lead, music with a click 8 frames into it, padding. */
function clickBuffer(context: BaseAudioContext): AudioBuffer {
  const frames = Math.round(((1105 + 22_050 + 695) / 44_100) * RATE);
  const buffer = context.createBuffer(1, frames, RATE);
  buffer.getChannelData(0)[CLICK_AT] = 1;
  return buffer;
}

/** The context frame the click of loop `n` should be heard at, beat 1 of loop 0 heard at context time `zeroS`. */
function clickFrame(zeroS: number, rate: number, n: number): number {
  const clickS = CLICK_AT / RATE - CLICK_LEAD_S;
  return (zeroS + (clickS + n * 0.5) / rate) * RATE;
}

/**
 * The onset fixture: offline renders through the package's own mixer and
 * applier, timed by planMusic, measured in frames of the 48 kHz output.
 */
const mount: FixtureMount = () => {
  const loader = new AssetLoader(catalog, webMedia());
  const loaded = loader.load('tracks', {
    owner: {},
    signal: new AbortController().signal,
  });
  return {
    /**
     * Beat 1 of a shipped track planned for sim zero, heard at context time
     * 0.2: where the track's first transient sits in its music (the lead
     * taken right, it is the same in every engine), and how far the render
     * lags the decoded music started at 0.2.
     */
    async beat(track: Track, rate: number, mobileRate?: number) {
      await loaded;
      const meta = { sound: track, ...catalog.entries[track] };
      if (meta.kind !== 'audio') throw new Error(`${track} is not a sound`);
      const decoder = new OfflineAudioContext(1, 1, mobileRate ?? RATE);
      const budget = mobileRate
        ? DEVICE_BUDGETS.mobile
        : DEVICE_BUDGETS.desktop;
      const bank = new SoundBank(decoder, createBudget(budget));
      const bytes = loader.encoded(track);
      if (bytes === null) throw new Error(`${track} did not load`);
      const decoded = await bank.decode(track, bytes, {
        group: 'tracks',
        use: 'music',
      });
      if (!decoded.ok) throw new Error(decoded.error);
      const buffer = decoded.value;
      if (!(buffer instanceof AudioBuffer))
        throw new Error('not an AudioBuffer');
      const leadS = musicLead(meta, buffer.duration);
      const musicS =
        onsetS(buffer.getChannelData(0), buffer.sampleRate) - leadS;
      const { context, applier, latencyS } = await offline(1.7, (s) =>
        s === track ? buffer : null,
      );
      const device = (simS: number) => simS + 0.2;
      applier.music(
        planMusic(meta, {
          rate,
          zeroS: 0,
          nowS: -1,
          decodedS: buffer.duration,
          device,
        }),
      );
      const out = await context.startRendering();
      const lag = lagFrames(
        out.getChannelData(0),
        0.2 * RATE,
        buffer.getChannelData(0),
        leadS * buffer.sampleRate,
        (rate * buffer.sampleRate) / RATE,
      );
      return {
        decodedLength: buffer.length,
        sampleRate: buffer.sampleRate,
        leadMs: leadS * 1000,
        latencyMs: latencyS * 1000,
        musicOnsetMs: musicS * 1000,
        errorMs: (lag / RATE) * 1000,
      };
    },
    /** The propeller master ends mid-swing. Count the last audible sample even if the decoder kept padding. */
    async blade() {
      await loader.load('blades', {
        owner: {},
        signal: new AbortController().signal,
      });
      const bytes = loader.encoded('blades');
      if (!bytes) throw new Error('No Meat Copter');
      const meta = catalog.entries.blades;
      if (meta.kind !== 'audio') throw new Error('No blade recording');
      const decoder = new OfflineAudioContext(1, 1, RATE);
      const bank = new SoundBank(decoder, createBudget(DEVICE_BUDGETS.desktop));
      const result = await bank.decode('blades', bytes, {
        group: 'blades',
        use: 'effect',
      });
      if (!result.ok) throw new Error(result.error);
      const buffer = result.value;
      const lead = musicLead({ sound: 'blades', ...meta }, buffer.duration);
      const end = Math.round(
        (lead + meta.samples / meta.rate) * buffer.sampleRate,
      );
      const channel = buffer.getChannelData(0);
      let last = 0;
      for (let i = end - 1; i < channel.length; i++)
        last = Math.max(last, Math.abs(channel[i] ?? 1));
      await loaded;
      const stereo = loader.encoded('farm');
      if (!stereo) throw new Error('No stereo soundtrack');
      const song = await decoder.decodeAudioData(decodableCopy(stereo));
      const spin = channel.subarray(
        end - Math.round(buffer.sampleRate * 0.025),
        end - Math.round(buffer.sampleRate * 0.01),
      );
      return {
        last,
        before: Math.abs(channel[end - 2] ?? 1),
        peak: Math.max(...spin.map(Math.abs)),
        rate: buffer.sampleRate,
        cuts: await bladeReleases(buffer, await latency),
        overlap: await silentSong(buffer, song),
      };
    },

    /** Every click of 20 loops at `rate`, beat 1 heard at context time 0.05: each one's error in frames, and the chain delay made good. */
    async seam(rate: number) {
      const seconds = 0.1 + (20 * 0.5) / rate;
      let buffer: AudioBuffer | null = null;
      const { context, applier, latencyS } = await offline(
        seconds,
        () => buffer,
      );
      buffer = clickBuffer(context);
      const device = (simS: number) => simS + 0.05;
      applier.music(
        planMusic(CLICK, {
          rate,
          zeroS: 0,
          nowS: -1,
          decodedS: buffer.duration,
          device,
        }),
      );
      const out = await context.startRendering();
      const frames = Array.from({ length: 20 }, (_, n) =>
        clickFrame(0.05, rate, n),
      );
      return {
        errors: clickErrors(out.getChannelData(0), frames),
        latencyFrames: latencyS * RATE,
      };
    },
    /**
     * A late join: `how` 'plan' joins at sim 0.3, planMusic seeking;
     * 'past' plans for a start already gone, the applier seeking. Returns
     * the error in frames of the first click after the seam, and that no
     * click of the loop before it sounded.
     */
    async late(rate: number, how: 'plan' | 'past') {
      let buffer: AudioBuffer | null = null;
      const { context, applier } = await offline(1, () => buffer);
      buffer = clickBuffer(context);
      const shift = how === 'plan' ? -0.25 : 0.15 - 0.5 / rate;
      const device = (simS: number) => simS + shift;
      applier.music(
        planMusic(CLICK, {
          rate,
          zeroS: 0,
          nowS: how === 'plan' ? 0.3 : -1,
          decodedS: buffer.duration,
          device,
        }),
      );
      const out = await context.startRendering();
      const [first, second] = clickErrors(out.getChannelData(0), [
        clickFrame(shift, rate, 1),
        clickFrame(shift, rate, 2),
      ]);
      return { first, second };
    },
  };
};

export default mount;
