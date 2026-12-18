import {
  connectGraph,
  createContext,
  playBuffer,
  release,
  stopVoices,
  type Voices,
} from '../legacy/audio/graph';
import { soundFile } from '../legacy/audio/samples';
import type { AudioId } from './ids';
import { TRACK_LEAD, type TrackId } from '../sim/chart/music';

/** Effects the brawl plays; loaded before the first wave. */
export const FURY_SOUNDS = [
  'kick',
  'splat',
  'squish',
  'boneclatter',
  'explosion',
  'coin',
  'honk',
  'goose',
  'sheep',
  'laugh',
  'crowd',
  'fanfare',
  'win',
  'lose',
  'warning',
  'ring',
  'boing',
  'rebound',
  'glassbreak',
  'piano',
  'nuclear',
  'ui-click',
  'upgrade',
  'equip',
  'stamp',
  'flap',
  'flip',
  'jump',
  'woodbreak',
  'metalcrash',
  'teethchomp',
  'wind',
  'eject',
  'ghost',
  'gallop',
  'blackhole',
  'baler',
  'ufo',
  'water',
  'insurance',
  'tissue-stretch',
  'bone-pop',
  'wet-baler',
  'sausage-march',
  'vacuum-pack',
  'blood-bag',
  'receipt-rip',
  'ufo-sneeze',
  'rib-xylophone',
  'tooth-plink',
  'wringer',
  'monster-belch',
  'organ-windup',
  'bouquet-chomp',
  'soul-reject',
  'gore-ignite',
  'organ-applause',
  'gas-spring',
  'retina-zap',
  'haunted-encore',
  'barbershop',
  'shave',
  'contralto',
  'wobble',
  'lovelight',
] as const satisfies readonly AudioId[];

/** One effect the brawl can play. */
export type FurySfx = (typeof FURY_SOUNDS)[number];

/** Which halves of the mix are audible. */
export interface FuryMix {
  music: boolean;
  effects: boolean;
}

interface Playing {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/**
 * Sound for the brawl, and its clock. While the audio device runs, simulation
 * time is read from it, so attackers stay on the beat however frames fall.
 */
export class FurySound {
  private readonly context = createContext();
  private readonly graph;
  private readonly voices: Voices = new Map();
  private readonly buffers = new Map<AudioId, AudioBuffer>();
  private readonly work = new AbortController();
  private music: Playing | null = null;
  private wanted: TrackId | null = null;
  /** Device time of simulation time zero. */
  private origin = 0;
  private onDevice = false;
  private wallOrigin = 0;
  private wallPaused = 0;
  private rumble = true;
  /** Whether the game wants sound now; the device is brought round to it in order. */
  private intent: 'running' | 'paused' = 'running';
  private settling: Promise<void> = Promise.resolve();

  constructor(mix: FuryMix) {
    this.graph = this.context ? connectGraph(this.context, true, mix) : null;
    this.setMix(mix);
  }

  /** Mutes or restores music and effects. */
  setMix(mix: FuryMix) {
    this.rumble = mix.effects;
    if (!this.graph) return;
    this.graph.musicGain.gain.value = mix.music ? 0.5 : 0;
    this.graph.effectGain.gain.value = mix.effects ? 1 : 0;
  }

  /** Wakes the audio device. Must be called from a tap or key press. */
  async unlock() {
    if (!this.context || this.context.state === 'running') return;
    try {
      await this.context.resume();
    } catch {
      this.onDevice = false;
    }
  }

  /** Fetches and decodes sounds that are not in memory yet. */
  async load(ids: readonly AudioId[]) {
    const context = this.context;
    if (!context) return;
    await Promise.all(
      ids.map(async (id) => {
        if (this.buffers.has(id)) return;
        const result = await soundFile(context, id, this.work.signal);
        if (result.buffer) this.buffers.set(id, result.buffer);
      }),
    );
  }

  /** Starts simulation time at zero, on the device clock when it is running. */
  startClock() {
    this.onDevice = this.context?.state === 'running';
    this.origin = (this.context?.currentTime ?? 0) + 0.06;
    this.wallOrigin = performance.now() / 1000 + 0.06;
    this.wallPaused = 0;
  }

  private latency() {
    const context = this.context;
    if (!context) return 0;
    const reported = context.outputLatency || context.baseLatency || 0;
    return Math.min(0.3, Math.max(0, reported));
  }

  /** Simulation time as the player hears it right now. */
  now() {
    if (this.onDevice && this.context)
      return this.context.currentTime - this.origin - this.latency();
    if (this.wallPaused > 0) return this.wallPaused - this.wallOrigin;
    return performance.now() / 1000 - this.wallOrigin;
  }

  /** Freezes the clock and the music. */
  async pause() {
    if (this.wallPaused === 0) this.wallPaused = performance.now() / 1000;
    this.intent = 'paused';
    await this.settle();
  }

  /** Lets the clock run again from where it stopped. */
  async resume() {
    if (this.wallPaused > 0) {
      this.wallOrigin += performance.now() / 1000 - this.wallPaused;
      this.wallPaused = 0;
    }
    this.intent = 'running';
    await this.settle();
  }

  /**
   * Brings the device to what the game wants, one call at a time, so a
   * resume made while a suspend is under way waits for it and then resumes,
   * instead of reading 'running' and leaving the game silent. A step the
   * device refuses rejects its own caller's promise; the next step runs all
   * the same.
   */
  private settle() {
    const step = () => this.reach();
    this.settling = this.settling.then(step, step);
    return this.settling;
  }

  private async reach() {
    const context = this.context;
    if (!context) return;
    if (this.intent === 'paused' && context.state === 'running')
      await context.suspend();
    if (this.intent === 'running' && context.state === 'suspended')
      await context.resume();
  }

  /** Plays one effect now. `rate` also shifts its pitch. */
  play(id: FurySfx, volume = 1, rate = 1, priority = 1) {
    const buffer = this.buffers.get(id);
    if (!this.context || !this.graph || !buffer) return;
    if (this.context.state !== 'running') {
      if (this.intent === 'running') void this.settle();
      return;
    }
    const bus = this.graph.effectGain;
    playBuffer(this.context, bus, this.voices, buffer, priority, volume, rate);
  }

  /**
   * Shakes the phone: milliseconds, or a pattern of buzz and pause. Phones
   * that cannot, and players who turned effects off, feel nothing.
   */
  buzz(pattern: number | number[]) {
    if (!this.rumble || typeof navigator === 'undefined') return;
    if (!('vibrate' in navigator) || !navigator.userActivation?.hasBeenActive)
      return;
    navigator.vibrate(pattern);
  }

  /** Dips the music under a big hit. */
  duck() {
    if (!this.context || !this.graph) return;
    const gain = this.graph.duckGain.gain;
    const now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0.4, now, 0.02);
    gain.setTargetAtTime(1, now + 0.18, 0.14);
  }

  private fadeOut() {
    const playing = this.music;
    const context = this.context;
    this.music = null;
    if (!playing || !context) return;
    const now = context.currentTime;
    playing.gain.gain.setTargetAtTime(0, now, 0.08);
    playing.source.stop(now + 0.5);
  }

  private begin(track: TrackId, rate: number, zero: number) {
    const context = this.context;
    const buffer = this.buffers.get(track);
    if (!context || !this.graph || !buffer || this.wanted !== track) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    source.connect(gain);
    gain.connect(this.graph.musicGain);
    const when = this.origin + zero - TRACK_LEAD / rate;
    const late = context.currentTime - when;
    if (late <= 0) source.start(when);
    else source.start(context.currentTime, (late * rate) % buffer.duration);
    this.music = { source, gain };
  }

  /**
   * Starts a track so that its first beat is heard at simulation time `zero`,
   * fading out whatever was playing. A null track just fades to silence.
   */
  cue(track: TrackId | null, rate: number, zero: number) {
    this.fadeOut();
    this.wanted = track;
    if (!track) return;
    if (this.buffers.has(track)) this.begin(track, rate, zero);
    else void this.load([track]).then(() => this.begin(track, rate, zero));
  }

  /** Stops everything and gives the device back. */
  dispose() {
    this.work.abort();
    stopVoices(this.voices);
    this.fadeOut();
    release(this.context);
  }
}
