/**
 * FakeAudioContext: the Web Audio test double, from quarry:tests/support/studio.ts,
 * with the latency model of design §3.6. currentTime runs on the page clock
 * a test moves (FakeFrames), so the device, the clock and input stamps share
 * one time line. Nodes record their connections, starts and AudioParam
 * automation with its times.
 */

/**
 * How getOutputTimestamp answers: 'live' (the frame at the speaker), 'zero'
 * ({0, 0}, as Firefox and a just-started Chrome give), 'none' (no such
 * method), or a live timestamp with one half zeroed, for the clock's checks:
 * 'zero-context-time' ({0, performanceTime}) and 'zero-performance-time'
 * ({contextTime, 0}). Every mode gives {0, 0} until contextTime passes 0.
 */
export type FakeTimestamps =
  | 'live'
  | 'zero'
  | 'none'
  | 'zero-context-time'
  | 'zero-performance-time';

/** The settings of a FakeAudioContext. */
export interface FakeAudioOptions {
  /** The page clock in ms (a FakeFrames): output timestamps use it, and currentTime runs on it while the context runs. */
  readonly page: { now(): number };
  /** L, seconds from the context's output to the ear: a live timestamp's contextTime is currentTime − L. Default 0. */
  readonly outputLatency?: number;
  /** Reported only, default 0: the latency fallback subtracts it as well. */
  readonly baseLatency?: number;
  /** Default 'live'. */
  readonly timestamps?: FakeTimestamps;
  /** 'gesture' (default): only a resume() called inside gesture() starts it, as on iOS; 'allowed': it starts by itself and on any resume(). */
  readonly autoplay?: 'gesture' | 'allowed';
  /** How a resume() it may not obey answers: 'wait' (default; Chrome keeps it pending until a later start) or 'reject' (NotAllowedError, as WebKit can). */
  readonly refusal?: 'wait' | 'reject';
  /** currentTime moves in steps of this many seconds, as Firefox and Safari move it in chunks; 0 (default) moves it smoothly. Timestamps stay exact. */
  readonly quantumS?: number;
  /** Default 48000. */
  readonly sampleRate?: number;
}

/** One automation call on a FakeAudioParam. */
export interface FakeAutomation {
  readonly type: 'set' | 'linear' | 'exponential' | 'target';
  readonly value: number;
  readonly time: number;
  /** setTargetAtTime's time constant; 0 for the others. */
  readonly timeConstant: number;
}

/** An AudioParam that records its automation: `value` follows the latest call's target. */
export class FakeAudioParam {
  value: number;
  /** The automation scheduled, in call order; cancelScheduledValues removes calls from its time on. */
  readonly events: FakeAutomation[] = [];

  constructor(value: number) {
    this.value = value;
  }

  setValueAtTime(value: number, time: number): this {
    return this.add({ type: 'set', value, time, timeConstant: 0 });
  }

  linearRampToValueAtTime(value: number, time: number): this {
    return this.add({ type: 'linear', value, time, timeConstant: 0 });
  }

  exponentialRampToValueAtTime(value: number, time: number): this {
    return this.add({ type: 'exponential', value, time, timeConstant: 0 });
  }

  setTargetAtTime(value: number, time: number, timeConstant: number): this {
    return this.add({ type: 'target', value, time, timeConstant });
  }

  cancelScheduledValues(time: number): this {
    const kept = this.events.filter((event) => event.time < time);
    this.events.splice(0, this.events.length, ...kept);
    return this;
  }

  private add(event: FakeAutomation): this {
    this.events.push(event);
    this.value = event.value;
    return this;
  }
}

/** An audio node that records where it is connected. */
export class FakeAudioNode {
  readonly context: FakeAudioContext;
  /** The nodes it feeds, in connection order. */
  readonly outputs: FakeAudioNode[] = [];

  constructor(context: FakeAudioContext) {
    this.context = context;
  }

  connect<T extends FakeAudioNode>(destination: T): T {
    this.outputs.push(destination);
    return destination;
  }

  /** Disconnects from `destination`, or from everything. */
  disconnect(destination?: FakeAudioNode): void {
    const kept = this.outputs.filter(
      (node) => destination !== undefined && node !== destination,
    );
    this.outputs.splice(0, this.outputs.length, ...kept);
  }
}

/** A GainNode. */
export class FakeGainNode extends FakeAudioNode {
  channelCountMode: ChannelCountMode = 'max';
  readonly gain = new FakeAudioParam(1);
}

/** A DynamicsCompressorNode with the default settings. */
export class FakeCompressorNode extends FakeAudioNode {
  readonly threshold = new FakeAudioParam(-24);
  readonly knee = new FakeAudioParam(30);
  readonly ratio = new FakeAudioParam(12);
  readonly attack = new FakeAudioParam(0.003);
  readonly release = new FakeAudioParam(0.25);
}

/** A WaveShaperNode. */
export class FakeWaveShaperNode extends FakeAudioNode {
  curve: Float32Array<ArrayBuffer> | null = null;
  oversample: OverSampleType = 'none';
}

/** An AudioBuffer of silence. */
export class FakeAudioBuffer {
  readonly numberOfChannels: number;
  readonly length: number;
  readonly sampleRate: number;
  private readonly channels: Float32Array[];

  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.numberOfChannels = numberOfChannels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.channels = Array.from(
      { length: numberOfChannels },
      () => new Float32Array(length),
    );
  }

  get duration(): number {
    return this.length / this.sampleRate;
  }

  getChannelData(channel: number): Float32Array {
    const data = this.channels[channel];
    if (data === undefined)
      throw new RangeError(
        `[AGENT FIX]: FakeAudioBuffer has ${this.numberOfChannels} channels; there is no channel ${channel}.`,
      );
    return data;
  }
}

/** An AudioBufferSourceNode that records when and from where it starts and stops. */
export class FakeBufferSource extends FakeAudioNode {
  buffer: FakeAudioBuffer | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  readonly playbackRate = new FakeAudioParam(1);
  onended: (() => void) | null = null;
  /** start()'s arguments; null before it. */
  startAt: number | null = null;
  offset = 0;
  /** stop()'s time; null before it. */
  stopAt: number | null = null;
  /** True once its ended event has fired. */
  ended = false;

  start(when = 0, offset = 0): void {
    if (this.startAt !== null)
      throw new DOMException('a source starts once', 'InvalidStateError');
    this.startAt = when;
    this.offset = offset;
    this.context.started.push(this);
  }

  stop(when = 0): void {
    this.stopAt = when;
  }

  /** The context time it stops sounding: its stop time, or the buffer's end; null while it loops on. */
  get endsAt(): number | null {
    if (this.startAt === null) return null;
    if (this.stopAt !== null) return this.stopAt;
    if (this.loop || this.buffer === null) return null;
    const rate = this.playbackRate.value;
    return this.startAt + (this.buffer.duration - this.offset) / rate;
  }
}

/**
 * The AudioContext fake. It starts 'suspended' (autoplay 'allowed' starts
 * it at once) and changes state the way browsers do: in a microtask after
 * the call, resume() promises settling before the 'statechange' event. While
 * it runs, currentTime follows the page clock; otherwise it stands still.
 * A resume() of a running context with no suspend() or close() since
 * resolves at once, gesture or not, as browsers answer it. settle() lets every
 * pending change happen.
 */
export class FakeAudioContext extends EventTarget {
  outputLatency: number;
  baseLatency: number;
  timestamps: FakeTimestamps;
  /** Live timestamps are this many ms old when read; the clock carries them on by page time. */
  timestampLagMs = 0;
  readonly sampleRate: number;
  readonly destination: FakeAudioNode = new FakeAudioNode(this);
  /** Every source started, in start order. */
  readonly started: FakeBufferSource[] = [];
  /** How many times resume() and suspend() were called. */
  resumeCalls = 0;
  suspendCalls = 0;
  /** When true, createBuffer throws as a browser out of memory does. */
  declined = false;
  private readonly page: { now(): number };
  private readonly autoplay: 'gesture' | 'allowed';
  private readonly refusal: 'wait' | 'reject';
  private readonly quantumS: number;
  private current: AudioContextState = 'suspended';
  /** The state the calls made so far lead to (the spec's control thread state); `current` catches up in a microtask. */
  private control: AudioContextState = 'suspended';
  private activation: 'off' | 'on' = 'off';
  private anchorS = 0;
  private anchorMs = 0;
  private stoppedMs = 0;
  /** Pending resume() calls, answered when the context starts or closes. */
  private waiting: { resolve(): void; reject(reason: DOMException): void }[] =
    [];
  private readonly stampFn = () => this.timestamp();
  private readonly listeners = new Map<string, Set<unknown>>();

  constructor(o: FakeAudioOptions) {
    super();
    this.page = o.page;
    this.outputLatency = o.outputLatency ?? 0;
    this.baseLatency = o.baseLatency ?? 0;
    this.timestamps = o.timestamps ?? 'live';
    this.autoplay = o.autoplay ?? 'gesture';
    this.refusal = o.refusal ?? 'wait';
    this.quantumS = o.quantumS ?? 0;
    this.sampleRate = o.sampleRate ?? 48000;
    if (this.autoplay === 'allowed') {
      this.control = 'running';
      queueMicrotask(() => this.start());
    }
  }

  get state(): AudioContextState {
    return this.current;
  }

  get currentTime(): number {
    const exact = this.exact();
    const q = this.quantumS;
    return q > 0 ? Math.floor(exact / q + 1e-9) * q : exact;
  }

  /** The method while timestamps is not 'none'. */
  get getOutputTimestamp(): (() => AudioTimestamp) | undefined {
    return this.timestamps === 'none' ? undefined : this.stampFn;
  }

  override addEventListener(
    ...args: Parameters<EventTarget['addEventListener']>
  ): void {
    const set = this.listeners.get(args[0]) ?? new Set<unknown>();
    this.listeners.set(args[0], set.add(args[1]));
    super.addEventListener(...args);
  }

  override removeEventListener(
    ...args: Parameters<EventTarget['removeEventListener']>
  ): void {
    this.listeners.get(args[0])?.delete(args[1]);
    super.removeEventListener(...args);
  }

  /** How many listeners `type` events have, for leak checks. */
  listening(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }

  /** Runs `fn` as the DOM handler of a gesture with user activation: a resume() it calls synchronously may start the context. */
  gesture(fn: () => void): void {
    this.activation = 'on';
    try {
      fn();
    } finally {
      this.activation = 'off';
    }
  }

  resume(): Promise<void> {
    this.resumeCalls += 1;
    if (this.current === 'closed') return Promise.reject(closedError());
    if (this.current === 'running' && this.control === 'running')
      return Promise.resolve();
    const allowed = this.autoplay === 'allowed' || this.activation === 'on';
    // WebKit rejects at once; Chrome keeps the promise until a later start.
    if (!allowed && this.refusal === 'reject')
      return Promise.reject(
        new DOMException('no user activation', 'NotAllowedError'),
      );
    if (allowed) {
      this.control = 'running';
      queueMicrotask(() => this.start());
    }
    return new Promise((resolve, reject) =>
      this.waiting.push({ resolve, reject }),
    );
  }

  suspend(): Promise<void> {
    this.suspendCalls += 1;
    if (this.current === 'closed') return Promise.reject(closedError());
    this.control = 'suspended';
    return new Promise((resolve) =>
      queueMicrotask(() => {
        resolve();
        if (this.current !== 'closed') this.enter('suspended');
      }),
    );
  }

  close(): Promise<void> {
    if (this.current === 'closed') return Promise.reject(closedError());
    this.control = 'closed';
    return new Promise((resolve) =>
      queueMicrotask(() => {
        for (const pending of this.waiting.splice(0))
          pending.reject(closedError());
        resolve();
        this.enter('closed');
      }),
    );
  }

  /** The platform stops a running context: 'interrupted' (WebKit: a call, Siri) or 'suspended' (the back-forward cache). */
  interrupt(to: 'interrupted' | 'suspended' = 'interrupted'): void {
    if (this.current !== 'running') return;
    this.control = to;
    this.enter(to);
  }

  /** The interruption ends and WebKit restarts the context by itself, answering any resume() waiting. */
  endInterruption(): void {
    if (this.current !== 'interrupted') return;
    this.control = 'running';
    this.start();
  }

  /** Resolves once every state change already under way has happened and been announced. */
  settle(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  createGain(): FakeGainNode {
    return new FakeGainNode(this);
  }

  createDynamicsCompressor(): FakeCompressorNode {
    return new FakeCompressorNode(this);
  }

  createWaveShaper(): FakeWaveShaperNode {
    return new FakeWaveShaperNode(this);
  }

  createBufferSource(): FakeBufferSource {
    return new FakeBufferSource(this);
  }

  createBuffer(
    channels: number,
    length: number,
    rate: number,
  ): FakeAudioBuffer {
    if (this.declined) throw new RangeError('Insufficient memory');
    return new FakeAudioBuffer(channels, length, rate);
  }

  /**
   * Decodes as browsers do, detaching `data`: a mono buffer of one sample
   * per byte at the context's rate. No bytes reject with EncodingError, as
   * an undecodable file does.
   */
  decodeAudioData(data: ArrayBuffer): Promise<FakeAudioBuffer> {
    const length = data.byteLength;
    structuredClone(data, { transfer: [data] });
    if (length === 0)
      return Promise.reject(new DOMException('cannot decode', 'EncodingError'));
    return Promise.resolve(new FakeAudioBuffer(1, length, this.sampleRate));
  }

  /** Started sources still connected that have not stopped sounding by currentTime. */
  live(): FakeBufferSource[] {
    const now = this.currentTime;
    return this.started.filter((source) => {
      const end = source.endsAt;
      return source.outputs.length > 0 && (end === null || end > now);
    });
  }

  /** Fires onended, once, on every started source that has stopped sounding by currentTime; returns how many. */
  finish(): number {
    const now = this.currentTime;
    const done = this.started.filter((source) => {
      const end = source.endsAt;
      return !source.ended && end !== null && end <= now;
    });
    for (const source of done) {
      source.ended = true;
      source.onended?.();
    }
    return done.length;
  }

  private exact(): number {
    if (this.current !== 'running') return this.anchorS;
    return this.anchorS + (this.page.now() - this.anchorMs) / 1000;
  }

  private timestamp(): AudioTimestamp {
    const live = this.current === 'running';
    const ms = live ? this.page.now() - this.timestampLagMs : this.stoppedMs;
    const contextTime =
      this.exact() -
      this.outputLatency -
      (live ? this.timestampLagMs / 1000 : 0);
    if (this.timestamps === 'zero' || contextTime <= 0)
      return { contextTime: 0, performanceTime: 0 };
    return {
      contextTime: this.timestamps === 'zero-context-time' ? 0 : contextTime,
      performanceTime: this.timestamps === 'zero-performance-time' ? 0 : ms,
    };
  }

  private start(): void {
    if (this.current === 'closed') return;
    for (const pending of this.waiting.splice(0)) pending.resolve();
    this.enter('running');
  }

  /** Moves to `state` now and announces it in a microtask, freezing or restarting currentTime. */
  private enter(state: AudioContextState): void {
    if (state === this.current) return;
    if (this.current === 'running') {
      this.anchorS = this.exact();
      this.stoppedMs = this.page.now();
    }
    if (state === 'running') this.anchorMs = this.page.now();
    this.current = state;
    queueMicrotask(() => this.dispatchEvent(new Event('statechange')));
  }
}

/** What a closed context rejects with. */
function closedError(): DOMException {
  return new DOMException('the context is closed', 'InvalidStateError');
}
