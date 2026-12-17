/**
 * The mixer chain's delay on the page's engine: the compressor's look-ahead
 * and the limiter's oversampling delay every voice, by an amount each
 * engine sets, so the engine measures it once by rendering a click.
 */

import { Applier } from './applier.ts';
import { Mixer } from './mixer.ts';

/** Seconds rendered: far more than any chain delay seen (416 frames at 48 kHz in Chromium and WebKit). */
const PROBE_S = 0.1;

/**
 * The click's level: below the compressor's threshold, so the chain is
 * linear for it. The click opens a buffer of silence as long as the
 * render: Firefox's compressor stops when its source ends, so a click
 * alone never leaves its look-ahead.
 */
const CLICK = 0.1;

/** The centroid in frames of |x| over the loudest sample of `data` and the two either side. */
function peakFrame(data: Float32Array): number {
  let at = 0;
  for (let i = 1; i < data.length; i += 1)
    if (Math.abs(data[i] ?? 0) > Math.abs(data[at] ?? 0)) at = i;
  let weight = 0;
  let moment = 0;
  for (let i = Math.max(0, at - 2); i <= at + 2 && i < data.length; i += 1) {
    const w = Math.abs(data[i] ?? 0);
    weight += w;
    moment += w * i;
  }
  return weight > 0 ? moment / weight : 0;
}

/**
 * Seconds the mixer's chain delays a voice at `sampleRate` on this engine,
 * for Mixer.latencyS: a click played at 0 through a Mixer and Applier on an
 * OfflineAudioContext, found at its peak in the output. 0 where there is
 * no OfflineAudioContext (Node). Rejects when the render fails.
 */
export async function chainLatency(sampleRate: number): Promise<number> {
  if (typeof OfflineAudioContext !== 'function') return 0;
  const frames = Math.ceil(sampleRate * PROBE_S);
  const context = new OfflineAudioContext(1, frames, sampleRate);
  const click = context.createBuffer(1, frames, sampleRate);
  click.getChannelData(0).fill(CLICK, 0, 1);
  const caps = { music: 0, sfx: 1, ui: 0 };
  const applier = new Applier(context, new Mixer(context), () => click, caps);
  applier.play({
    sound: 'click',
    cue: 'click',
    key: 'click',
    whenS: 0,
    offsetS: 0,
    bus: 'sfx',
    gain: 1,
    rate: 1,
    priority: 0,
  });
  const rendered = await context.startRendering();
  return peakFrame(rendered.getChannelData(0)) / sampleRate;
}
