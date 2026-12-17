/**
 * The audio rigs for the tests: a page clock, a FakeAudioContext on it, the
 * device and clock over that context, or a mixer and applier over it. The
 * only module here that reaches into the testkit for its fakes.
 */

import {
  FakeAudioBuffer,
  FakeAudioContext,
  FakeAudioNode,
  type FakeAudioOptions,
  type FakeBufferSource,
  FakeCompressorNode,
  FakeGainNode,
  FakeWaveShaperNode,
} from '../../../testkit/src/index.ts';
import {
  Applier,
  type AudioClock,
  type Bus,
  createAudioClock,
  createAudioDevice,
  Mixer,
  type VoicePlan,
} from '../../src/index.ts';

export {
  FakeAudioBuffer,
  FakeAudioContext,
  FakeAudioNode,
  FakeCompressorNode,
  FakeGainNode,
  FakeWaveShaperNode,
};
export type { FakeBufferSource };

/** The page clock in ms (FramePort.now's time line), which only the test moves. */
export class Page {
  ms: number;

  constructor(startMs: number) {
    this.ms = startMs;
  }

  now(): number {
    return this.ms;
  }

  /** Moves the clock to `ms`, never back. */
  frame(ms: number): void {
    if (!(ms >= this.ms))
      throw new RangeError(`page time ${ms} is before ${this.ms}`);
    this.ms = ms;
  }
}

/** The fake's settings apart from its page clock. */
export type RigOptions = Omit<FakeAudioOptions, 'page'>;

/** A locked device on a fresh fake, its clock made at page time 1000 ms. */
export function rig(o: RigOptions = {}) {
  const page = new Page(1000);
  const context = new FakeAudioContext({ page, ...o });
  const device = createAudioDevice(() => context);
  const clock = createAudioClock(device, page);
  return { page, context, device, clock };
}

/** A rig whose device a gesture has started, its clock rebased to 0. */
export async function running(o: RigOptions = {}) {
  const r = rig(o);
  r.context.gesture(() => r.device.unlock('pointerup'));
  await r.context.settle();
  r.clock.rebase(0);
  return r;
}

/** Seconds as whole microseconds, so readings compare exactly. */
export function us(s: number): number {
  return Math.round(s * 1e6);
}

/**
 * Moves the page clock on by `seconds` in frames of `frameS` (60 Hz by
 * default), reading the clock after each; returns the readings.
 */
export function play(
  page: Page,
  clock: AudioClock,
  seconds: number,
  frameS = 1 / 60,
): number[] {
  const readings: number[] = [];
  const end = page.ms + seconds * 1000;
  while (page.ms < end - 1e-6) {
    page.frame(Math.min(end, page.ms + frameS * 1000));
    readings.push(clock.now());
  }
  return readings;
}

/** A running fake on its own page clock at 1000 ms, with a mixer and an applier over it, and the buffers the applier plays by sound. */
export async function mixing(
  caps: Readonly<Record<Bus, number>> = { music: 1, sfx: 4, ui: 2 },
) {
  const page = new Page(1000);
  const context = new FakeAudioContext({ page, autoplay: 'allowed' });
  await context.settle();
  const mixer = new Mixer(context);
  const buffers = new Map<string, FakeAudioBuffer>();
  const applier = new Applier(
    context,
    mixer,
    (sound) => buffers.get(sound) ?? null,
    caps,
  );
  return { page, context, mixer, applier, buffers };
}

/** A one-shot plan of cue `cue` keyed `key`, on 'sfx' at priority 1 from `whenS`, with `more` over it. */
export function voice(
  key: string,
  whenS: number,
  more: Partial<VoicePlan> = {},
): VoicePlan {
  return {
    sound: 'kick',
    cue: 'kick',
    key,
    whenS,
    offsetS: 0,
    bus: 'sfx',
    gain: 1,
    rate: 1,
    priority: 1,
    ...more,
  };
}

/** The gain node a source plays into: its voice gain. */
export function gainOf(source: FakeBufferSource | undefined): FakeGainNode {
  const node = source?.outputs[0];
  if (!(node instanceof FakeGainNode))
    throw new Error('the source is not connected to its voice gain');
  return node;
}

/** The music duck's gain: the node the music bus feeds. */
export function duckOf(mixer: Mixer): FakeGainNode {
  const bus = mixer.input('music');
  const node = bus instanceof FakeAudioNode ? bus.outputs[0] : undefined;
  if (!(node instanceof FakeGainNode))
    throw new Error('the music bus does not feed a duck gain');
  return node;
}

/** The bus gain a source's voice gain feeds. */
export function busOf(source: FakeBufferSource | undefined): FakeGainNode {
  const node = gainOf(source).outputs[0];
  if (!(node instanceof FakeGainNode))
    throw new Error('the voice gain is not connected to a bus');
  return node;
}
