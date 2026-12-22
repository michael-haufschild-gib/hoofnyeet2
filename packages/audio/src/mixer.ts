/**
 * The mixer (design §3.6): buses into master → compressor → tanh limiter,
 * from quarry:lib/game/audio/graph.ts. A bus mute is absolute and apart from
 * the music duck, so a duck never brings a muted bus back and a mute never
 * cuts a duck short.
 */

import type { Bus, Duck } from './plan.ts';

/** What the mixer and applier use of an AudioParam. */
export interface MixParam {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  setTargetAtTime(
    target: number,
    startTime: number,
    timeConstant: number,
  ): unknown;
  cancelScheduledValues(cancelTime: number): unknown;
}

/** What they use of an AudioNode. */
export interface MixNode {
  connect(destination: MixNode): unknown;
  disconnect(): void;
}

/** A GainNode. */
export interface MixGain extends MixNode {
  channelCountMode: ChannelCountMode;
  readonly gain: MixParam;
}

/** A DynamicsCompressorNode. */
export interface MixCompressor extends MixNode {
  readonly threshold: MixParam;
  readonly knee: MixParam;
  readonly ratio: MixParam;
  readonly attack: MixParam;
  readonly release: MixParam;
}

/** A WaveShaperNode. */
export interface MixShaper extends MixNode {
  curve: Float32Array<ArrayBuffer> | null;
  oversample: OverSampleType;
}

/** A decoded AudioBuffer. */
export interface MixBuffer {
  getChannelData(channel: number): Float32Array;
  readonly duration: number;
  readonly length: number;
  readonly numberOfChannels: number;
  readonly sampleRate: number;
}

/** An AudioBufferSourceNode. */
export interface MixSource extends MixNode {
  buffer: MixBuffer | null;
  loop: boolean;
  loopStart: number;
  loopEnd: number;
  readonly playbackRate: MixParam;
  onended: ((ev: Event) => unknown) | null;
  start(when: number, offset: number): void;
  stop(when: number): void;
}

/**
 * What the mixer and applier use of a BaseAudioContext: an AudioContext, an
 * OfflineAudioContext (onsets rendered in the browser specs) or the
 * testkit's FakeAudioContext.
 */
export interface MixContext {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: MixNode;
  createGain(): MixGain;
  createDynamicsCompressor(): MixCompressor;
  createWaveShaper(): MixShaper;
  createBufferSource(): MixSource;
}

/** Whether a bus is heard. */
export type Audibility = 'audible' | 'muted';

/** Each bus's level while audible, under the master's 0.8: the mix Fury shipped with. */
export const BUS_LEVELS: Readonly<Record<Bus, number>> = Object.freeze({
  music: 0.5,
  sfx: 0.65,
  ui: 0.65,
});

const MASTER = 0.8;
/** Enough samples for a live wave to reach zero while the next kick starts immediately. */
const RELEASE_S = 0.005;
/** A track change fades the old track with this time constant, and stops it this long after. */
const TRACK_FADE_TC = 0.08;
const TRACK_STOP_S = 0.5;
const TAIL_S = 6 * TRACK_FADE_TC;
const TAIL_GAIN = Math.exp(-6);
/** Web Audio's default render block in sample frames. */
export const RENDER_QUANTUM = 128;

/** How deep each duck dips the music, how long it holds, and its release time constant. */
const DUCKS: Readonly<
  Record<Duck, { depth: number; holdS: number; releaseS: number }>
> = Object.freeze({
  hit: Object.freeze({ depth: 0.7, holdS: 0.12, releaseS: 0.1 }),
  big: Object.freeze({ depth: 0.4, holdS: 0.18, releaseS: 0.14 }),
});

/** The compressor's settings: hard and fast, catching what the buses sum to. */
const COMPRESSOR = Object.freeze({
  threshold: -8,
  knee: 5,
  ratio: 20,
  attack: 0.003,
  release: 0.12,
});
const COMPRESSOR_PARAMS = Object.freeze([
  'threshold',
  'knee',
  'ratio',
  'attack',
  'release',
] as const);

/** Connects each node to the next. */
function connectInOrder(nodes: readonly MixNode[]): void {
  nodes.reduce((from, to) => {
    from.connect(to);
    return to;
  });
}

/** The duck's attack time constant. */
const DUCK_ATTACK_S = 0.02;

/** The limiter's curve: 0.87·tanh(1.2x) over [−1, 1]. */
function limiterCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(4096);
  for (let i = 0; i < curve.length; i += 1)
    curve[i] = 0.87 * Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 1.2);
  return curve;
}

/** Preserve the level a partial ramp reached before cancelling its destination. */
function anchorGain(param: MixParam, atS: number): number {
  const value = param.value;
  param.cancelScheduledValues(atS);
  param.setValueAtTime(value, atS);
  return value;
}

/** A ducking voice as the mixer reads it: its duck and the context time it starts sounding. */
export interface Ducking {
  /** A source bus can be muted before this attack. Direct envelopes have no source. */
  readonly bus?: Bus;
  readonly kind: Duck;
  readonly atS: number;
}

/** A change of the duck gain: from `atS` it heads for `level` with time constant `tc`. */
interface DuckStep {
  readonly atS: number;
  readonly level: number;
  readonly tc: number;
}

/** Where the duck gain heads with no duck held: back up, as after a big duck. */
const LET_BACK: DuckStep = Object.freeze({
  atS: 0,
  level: 1,
  tc: DUCKS.big.releaseS,
});

/** The music's level at `t`: the deepest duck holding then, 1 when none holds. */
function levelAt(ducks: readonly Ducking[], t: number): number {
  let level = 1;
  for (const { kind, atS } of ducks) {
    const { depth, holdS } = DUCKS[kind];
    if (atS <= t && t < atS + holdS) level = Math.min(level, depth);
  }
  return level;
}

/** The release time constant at `t`: that of the deepest duck whose hold ends then. */
function releaseAt(ducks: readonly Ducking[], t: number): number {
  let deepest = LET_BACK.level;
  let tc = LET_BACK.tc;
  for (const { kind, atS } of ducks) {
    const { depth, holdS, releaseS } = DUCKS[kind];
    if (atS + holdS === t && depth < deepest) {
      deepest = depth;
      tc = releaseS;
    }
  }
  return tc;
}

/**
 * The duck gain's changes for `ducks`, in time order: each dips the music
 * at its start and holds for its hold, the deepest winning where holds
 * overlap, and the music comes back as the last hold ends.
 */
function envelope(ducks: readonly Ducking[]): DuckStep[] {
  const times = new Set<number>();
  for (const { kind, atS } of ducks) {
    times.add(atS);
    times.add(atS + DUCKS[kind].holdS);
  }
  const steps: DuckStep[] = [];
  let level = 1;
  for (const atS of [...times].sort((a, b) => a - b)) {
    const next = levelAt(ducks, atS);
    if (next === level) continue;
    const tc = next < level ? DUCK_ATTACK_S : releaseAt(ducks, atS);
    steps.push({ atS, level: next, tc });
    level = next;
  }
  return steps;
}

/** The bus graph of one context. */
export class Mixer {
  /**
   * Seconds the chain delays what passes through it: the compressor's
   * look-ahead and the limiter's oversampling (416 frames at 48 kHz in
   * Chromium). The applier starts scheduled voices this much early, so they
   * are heard at their time; chainLatency measures it on the page's engine.
   */
  latencyS = 0;
  private readonly context: MixContext;
  private readonly master: MixGain;
  private readonly output: MixGain;
  private outputAllowed: boolean;
  private retiredUntilS = 0;
  private readonly chain: readonly MixNode[];
  private readonly buses: Readonly<Record<Bus, MixGain>>;
  private readonly ducking: MixGain;
  private readonly muted = new Set<Bus>();
  private requested: readonly Ducking[] = [];
  private heard: readonly Ducking[] = [];
  // A stopped voice can still be fading, even after the applier forgets it.
  private readonly routed = new Set<Bus>();
  private quietAtS: number | null = null;
  /** Extra time to deliver an immediate release to a running audio thread. */
  readonly releaseLeadS: number;

  /** Offline renders receive their automation before the first sample. A live device is already rendering. */
  constructor(
    context: MixContext,
    mode: 'live' | 'offline' = 'offline',
    outputAllowed = true,
  ) {
    this.context = context;
    this.releaseLeadS =
      mode === 'live' ? (2 * RENDER_QUANTUM) / context.sampleRate : 0;
    this.master = context.createGain();
    // A stereo track joining a mono hit can reset the compressor's look-ahead,
    // even on a muted bus. Keep the default two channels for the whole chain.
    this.master.channelCountMode = 'explicit';
    this.master.gain.value = MASTER;
    const compressor = context.createDynamicsCompressor();
    for (const name of COMPRESSOR_PARAMS)
      compressor[name].value = COMPRESSOR[name];
    const limiter = context.createWaveShaper();
    limiter.curve = limiterCurve();
    limiter.oversample = '2x';
    this.output = context.createGain();
    this.outputAllowed = outputAllowed;
    if (!outputAllowed) this.output.gain.value = 0;
    connectInOrder([
      this.master,
      compressor,
      limiter,
      this.output,
      context.destination,
    ]);
    this.ducking = context.createGain();
    this.ducking.connect(this.master);
    this.buses = {
      music: this.bus('music'),
      sfx: this.bus('sfx'),
      ui: this.bus('ui'),
    };
    this.buses.music.connect(this.ducking);
    this.buses.sfx.connect(this.master);
    this.buses.ui.connect(this.master);
    this.chain = [this.master, compressor, limiter, this.output, this.ducking];
  }

  /** The node a voice on `bus` connects to. */
  input(bus: Bus): MixNode {
    this.routed.add(bus);
    return this.buses[bus];
  }

  /**
   * Reach zero at endS and keep processing silence through the compressor's
   * look-ahead. Firefox can discard the last block of even a perfect fade
   * when the last input stops or its gain becomes a constant zero.
   */
  release(param: MixParam, endS: number): number {
    param.linearRampToValueAtTime(0, endS);
    const drained = endS + this.latencyS;
    if (drained > endS) param.linearRampToValueAtTime(0, drained);
    return drained;
  }

  /** Carry a track change down to its last 20 ms, then let release land exactly on zero. */
  fadeTrack(param: MixParam, now: number): number {
    const level = anchorGain(param, now);
    param.setTargetAtTime(0, now, TRACK_FADE_TC);
    param.setValueAtTime(level * TAIL_GAIN, now + TAIL_S);
    return now + TRACK_STOP_S;
  }

  /**
   * A live graph can render two blocks between currentTime and receipt of
   * a gain change. A 5 ms release scheduled for now can arrive entirely
   * in the past. Hold the current level until the full ramp can reach it.
   */
  holdGain(param: MixParam, holdS = 0): number {
    const from = anchorGain(param, this.context.currentTime);
    const at = this.context.currentTime + this.releaseLeadS + holdS;
    if (this.releaseLeadS + holdS > 0) param.linearRampToValueAtTime(from, at);
    return at;
  }

  /** Slide from the current sample even if a second gesture reverses a fade. */
  private glide(param: MixParam, level: number, holdS = 0) {
    const end = this.holdGain(param, holdS) + RELEASE_S;
    if (level === 0) return this.release(param, end);
    param.linearRampToValueAtTime(level, end);
    return null;
  }

  /** Seconds until the final release leaves the limiter. The game clock can pause immediately. */
  fadeDevice(quiet: boolean): number {
    if (this.routed.size === 0) return 0;
    // A late revocation can still be mid-fade when the master goes quiet.
    if (!quiet && !this.outputAllowed && this.drained) this.resetOutput();
    // A menu press can wake the device while old voices are still fading.
    // Lifting the master during their release would briefly bring them back.
    const waking = !quiet && this.quietAtS !== null && !this.drained;
    this.quietAtS = this.glide(
      this.master.gain,
      quiet ? 0 : MASTER,
      waking ? RELEASE_S : 0,
    );
    return quiet ? this.releaseLeadS + RELEASE_S + this.latencyS : 0;
  }

  /** A frozen renderer cannot drain a release. Close its gate before the first returning sample. */
  allowOutput(allowed: boolean, rendering: boolean): void {
    if (allowed === this.outputAllowed) return;
    this.outputAllowed = allowed;
    if (
      rendering &&
      this.routed.size > 0 &&
      !this.drained &&
      this.context.currentTime >= this.retiredUntilS
    )
      this.glide(this.output.gain, allowed ? 1 : 0);
    else this.resetOutput();
  }

  /**
   * Ramp a held recording up downstream of the limiter. When the whole
   * frozen mix was discarded, keep its buffered samples silent until the
   * first new input can reach this point in the chain.
   */
  recoverOutput(voices: 'held' | 'retired' = 'held'): void {
    if (this.routed.size === 0 || this.drained) return;
    if (voices === 'retired')
      this.retiredUntilS = this.context.currentTime + this.latencyS;
    this.resetOutput();
  }

  private resetOutput(): void {
    const now = this.context.currentTime;
    const gain = this.output.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(0, now);
    if (!this.outputAllowed) return;
    const at = Math.max(now, this.retiredUntilS);
    if (at > now) gain.setValueAtTime(0, at);
    gain.linearRampToValueAtTime(1, at + RELEASE_S);
  }

  /** A delayed suspend timer may leave a completely silent graph running. */
  get drained(): boolean {
    return this.quietAtS !== null && this.context.currentTime >= this.quietAtS;
  }

  /** The requested state, even while its gain is moving. */
  isMuted(bus: Bus): boolean {
    return this.muted.has(bus);
  }

  /** A mute before playback is immediate. A live bus may wait for an old tail before rising. */
  mute(bus: Bus, to: Audibility, quietAtS = 0): void {
    const level = to === 'muted' ? 0 : BUS_LEVELS[bus];
    const gain = this.buses[bus].gain;
    const now = this.context.currentTime;
    const wait = level ? Math.max(0, quietAtS - now - this.releaseLeadS) : 0;
    // An unused bus may not be pulled yet. Scheduled automation alone leaves
    // its old gain readable until the first render, including by holdGain.
    if (!this.routed.has(bus)) gain.value = level;
    else if (now > 0 || wait > 0) this.glide(gain, level, wait);
    else gain.setValueAtTime(level, now);
    if (to === 'muted') this.muted.add(bus);
    else this.muted.delete(bus);
    if (this.requested.some((d) => d.bus === bus && d.atS > now))
      this.duck(this.requested);
  }

  /**
   * Sets the music duck from now on to what `ducks` make of it: each dips
   * the music from its start for its hold, the deepest winning where holds
   * overlap. Hand it every ducking voice there is, started or not, on every
   * change, reusing each attack's object. A muted attack stays silent and
   * an audible one keeps its hold, even if the player switches mix mid-hit.
   */
  duck(ducks: readonly Ducking[]): void {
    const now = this.context.currentTime;
    const heard = ducks.filter((d) => this.audible(d, now));
    this.requested = ducks;
    if (
      heard.length === this.heard.length &&
      heard.every((d, i) => this.heard[i] === d)
    )
      return;
    this.heard = heard;
    const steps = envelope(heard);
    let current = LET_BACK;
    for (const step of steps) if (step.atS <= now) current = step;
    const gain = this.ducking.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(current.level, now, current.tc);
    for (const { atS, level, tc } of steps)
      if (atS > now) gain.setTargetAtTime(level, atS, tc);
  }

  // Latch the decision at attack. A later unmute must not revive a silent hit.
  private audible(d: Ducking, now: number): boolean {
    if (d.atS <= now && this.requested.includes(d))
      return this.heard.includes(d);
    return d.bus === undefined || !this.muted.has(d.bus);
  }

  /** Disconnects the whole graph. */
  dispose(): void {
    for (const node of [...this.chain, ...Object.values(this.buses)])
      node.disconnect();
  }

  private bus(bus: Bus): MixGain {
    const gain = this.context.createGain();
    gain.gain.value = BUS_LEVELS[bus];
    return gain;
  }
}
