/**
 * Music plans (design §3.6): where a looping track starts and loops so its
 * first beat is heard at a given sim time, whichever way the engine decoded
 * it. Pure. The lead and loop points come from the catalog's LAME delay and
 * padding against the decoded length, so no game keeps a lead constant.
 */

import type { AudioEntry } from '@kiln/assets';
import type { VoicePlan } from './plan.ts';

/**
 * A track as the catalog measured it (an AudioEntry with its id): the music
 * is `samples` long at `rate`. The first beat can follow a recorded count-in.
 */
export interface MusicMeta<Sound extends string = string> extends Pick<
  AudioEntry,
  'samples' | 'rate' | 'delaySamples' | 'paddingSamples'
> {
  readonly sound: Sound;
  /** First sample of the loop in the gapless file. Defaults to the beginning. */
  readonly startSample?: number;
}

/** When and how fast a track plays: planMusic's second argument. */
export interface MusicTiming {
  /** playbackRate: 1.2 plays the track a fifth faster. */
  readonly rate: number;
  /** The sim time beat 1 is heard at. */
  readonly zeroS: number;
  /** The sim time heard now (AudioClock.now). */
  readonly nowS: number;
  /** The decoded buffer's duration in seconds. */
  readonly decodedS: number;
  /** The context time of a sim time (AudioClock.device). */
  device(simS: number): number;
}

/** The cue name every music voice carries. */
export const MUSIC_CUE = 'music';

/**
 * Samples every MP3 decoder lags by, which the catalog's delaySamples
 * counts in. A decoder that trims nothing puts all of delaySamples before
 * the music.
 */
const MP3_DECODER_DELAY = 529;

/**
 * Buffer seconds before the music's first sample in a decode `decodedS`
 * long. Nearer the gapless length (samples alone: Chromium and Firefox
 * honour the LAME tag), 0. Nearer the tag-blind length (delay + samples +
 * padding: WebKit ignores the tag), the encoder delay alone: WebKit's
 * decoder trims its own 529-sample lag from the start and flushes it at
 * the end, as the onset specs measure.
 */
export function musicLead(m: MusicMeta, decodedS: number): number {
  const gaplessS = m.samples / m.rate;
  const blindS = (m.delaySamples + m.samples + m.paddingSamples) / m.rate;
  const blind = Math.abs(decodedS - blindS) < Math.abs(decodedS - gaplessS);
  if (!blind) return 0;
  return Math.max(0, m.delaySamples - MP3_DECODER_DELAY) / m.rate;
}

/** `offsetS` brought inside the loop it has run past. */
export function wrapLoop(
  offsetS: number,
  loop: readonly [number, number],
): number {
  const [startS, endS] = loop;
  if (offsetS < endS) return offsetS;
  return startS + ((offsetS - startS) % (endS - startS));
}

/**
 * The voice that plays track `m` so beat 1 is heard at sim time
 * `o.zeroS` and every loop after it lands on the grid: on the 'music' bus,
 * looping over the music alone, keyed `<sound>@<zeroS>`, so planning the
 * same cue again keeps the voice playing (AudioEngine.music). Planned
 * before its start, it skips any count-in. Planned late (a late join,
 * a reseek), it starts at `o.nowS` as far in as the music has got.
 */
export function planMusic<Sound extends string>(
  m: MusicMeta<Sound>,
  o: MusicTiming,
): VoicePlan<Sound> {
  const leadS = musicLead(m, o.decodedS);
  const first = m.startSample ?? 0;
  if (!Number.isInteger(first) || first < 0 || first >= m.samples)
    throw new RangeError('The first beat must be a sample inside the track.');
  const beatS = leadS + first / m.rate;
  const loop: readonly [number, number] = [beatS, leadS + m.samples / m.rate];
  // Decoder pre-roll is silent. A count-in may have music right up to beat one.
  const offset = first === 0 ? 0 : beatS;
  const startSim = o.zeroS - (beatS - offset) / o.rate;
  const late = o.nowS > startSim;
  return {
    sound: m.sound,
    cue: MUSIC_CUE,
    key: `${m.sound}@${o.zeroS}`,
    whenS: o.device(late ? o.nowS : startSim),
    offsetS: late
      ? wrapLoop(beatS + (o.nowS - o.zeroS) * o.rate, loop)
      : offset,
    bus: 'music',
    gain: 1,
    rate: o.rate,
    loop,
    priority: 3,
  };
}
