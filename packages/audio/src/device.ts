/**
 * The audio device (design §3.6): the page's one AudioContext and the state
 * machine over it. The context is made at once, so sounds can decode before
 * the first gesture, and it starts only when a gesture resumes it, as the
 * browsers' autoplay rules demand.
 */

import { type GestureKind, signal, type SignalSource } from '@kiln/core';

/**
 * Where the device stands:
 * - 'locked': it has never run; a gesture's unlock() starts it.
 * - 'running': sound plays and the context's clock advances.
 * - 'suspended': the game paused it with suspend(), or playback has
 *   started before and the context has not resumed yet.
 * - 'interrupted': it ran, then the platform stopped it (a phone call, Siri,
 *   the back-forward cache); a gesture's unlock() or resume() starts it
 *   again, and WebKit may restart it by itself.
 * - 'closed': there is no context (no Web Audio, or making one failed), or
 *   close() ended it.
 */
export type AudioState =
  | 'locked'
  | 'running'
  | 'suspended'
  | 'interrupted'
  | 'closed';

/**
 * What the device and its clock use of an AudioContext. AudioContext has it
 * all, and so does the testkit's FakeAudioContext.
 */
export interface DeviceContext extends EventTarget {
  /** 'interrupted' is WebKit's. A 'statechange' event follows every change. */
  readonly state: AudioContextState;
  /** Seconds of audio the context has rendered: the time sources are scheduled in. */
  readonly currentTime: number;
  /** Seconds the context takes to hand a rendered frame to the system. */
  readonly baseLatency: number;
  /** Seconds the system takes from there to the speaker; absent in Safari. */
  readonly outputLatency?: number;
  /** The frame at the speaker and when it got there; absent in older engines, {0, 0} until audio flows in some. */
  getOutputTimestamp?(): AudioTimestamp;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
}

/** The page's audio output: one context, its state, and the calls that move it. */
export interface AudioDevice<C extends DeviceContext = AudioContext> {
  /** Where the device stands now. */
  readonly state: AudioState;
  /** Resume was requested but the renderer has not started yet. A further pause withdraws the request. */
  readonly resumePending: boolean;
  /** True when the owner requested shutdown. A context can close on its own while a run is live. */
  readonly closedByOwner: boolean;
  /** The context everything plays on; null when there is none (state 'closed'). */
  readonly context: C | null;
  /**
   * Why no context was made, or the last resume, suspend or close the
   * context refused, as `<call>: <reason>` (the call of an unlock is its
   * gesture); null once the context runs.
   */
  readonly failure: string | null;
  /**
   * Starts a 'locked' or 'interrupted' device, and retries a resume() still
   * waiting. Call it in the DOM handler of every gesture
   * (InputPort.onGesture), before any await: it calls the context's resume()
   * synchronously, while the browser still counts the gesture as user
   * activation. A touch activates on pointerup and touchend, a mouse on
   * pointerdown, so every kind tries. A device the game suspended stays
   * suspended. A plain function, to pass as the gesture listener itself.
   */
  readonly unlock: (gesture: GestureKind) => void;
  /**
   * Pauses the device: 'suspended' at once, then the context. A context's
   * calls take effect in call order, so a start still under way ends
   * suspended too. Settles when the context has answered or a wake
   * cancels the pause while the mixer is fading.
   */
  suspend(): Promise<void>;
  /**
   * Undoes suspend(), calling the context's resume() synchronously, so call
   * it in a gesture's handler too. Before playback has ever started, a
   * resume returns the device to 'locked' so the page clock can advance.
   * A previously playing device stays 'suspended' until the context runs.
   * Neither passes through 'interrupted' on the way. A refusal lands in
   * failure. A pending resume answers only once a gesture's unlock() starts
   * the context, so watch on() rather than awaiting.
   */
  resume(): Promise<void>;
  /** Closes the context for good: 'closed' at once, and nothing reopens it. */
  close(): Promise<void>;
  /** Calls `fn` with each new state (not the current one); the returned function unsubscribes. */
  on(fn: (state: AudioState) => void): () => void;
}

/** What the game asks of the device; its state follows from this and the context's own state. */
type Want = 'run' | 'resume' | 'pause' | 'close';

/** Whether the context has ever run, which tells 'locked' from 'interrupted'. */
type History = 'fresh' | 'ran';

/** An error or rejection reason as one line. */
function messageOf(reason: unknown): string {
  return reason instanceof Error
    ? `${reason.name}: ${reason.message}`
    : String(reason);
}

/** Seconds to fade the master and clear the mixer chain. Zero when idle. */
type OutputFade = (quiet: boolean) => number;

/** Allow a render quantum on a device reporting zero, without holding a live track for a long hardware buffer. */
const MIN_DRAIN_S = 0.003;
const MAX_DRAIN_S = 0.02;

/** The AudioDevice over one context, or over none. */
class ContextDevice<C extends DeviceContext> implements AudioDevice<C> {
  readonly context: C | null;
  private fault: string | null;
  private want: Want = 'run';
  private history: History;
  /** Suspends the context has not answered yet: until then a running context may still be on its way to 'suspended'. */
  private suspending = 0;
  private readonly current: SignalSource<AudioState>;
  private readonly fade: OutputFade | undefined;
  private releaseS = 0;
  private pausing: Promise<void> | null = null;
  private cancelDelay: (() => void) | null = null;

  constructor(context: C | null, fault: string | null, fade?: OutputFade) {
    this.fade = fade;
    this.context = context;
    this.fault = fault;
    this.history = context?.state === 'running' ? 'ran' : 'fresh';
    this.current = signal(this.derive());
    context?.addEventListener('statechange', this.sync);
  }

  get state(): AudioState {
    return this.current.get();
  }

  get resumePending(): boolean {
    return this.want === 'resume';
  }

  get closedByOwner(): boolean {
    return this.want === 'close';
  }

  get failure(): string | null {
    return this.fault;
  }

  readonly unlock = (gesture: GestureKind): void => {
    const context = this.context;
    if (context === null || this.want === 'pause' || this.want === 'close')
      return;
    // A suspend already on the control thread can still read 'running' here.
    if (
      context.state === 'closed' ||
      (context.state === 'running' && this.suspending === 0)
    )
      return;
    void context.resume().then(this.sync, this.refused(gesture));
  };

  suspend(): Promise<void> {
    const context = this.open();
    if (context === null) return Promise.resolve();
    if (this.pausing !== null) return this.pausing;
    if (this.want === 'pause' && context.state === 'suspended')
      return Promise.resolve();
    this.want = 'pause';
    const pause = this.afterRelease(context);
    this.current.set(this.derive());
    return pause;
  }

  resume(): Promise<void> {
    const context = this.open();
    if (context === null) return Promise.resolve();
    if (this.want === 'pause') this.want = 'resume';
    this.cancelPause();
    const resumed = context.resume().then(this.sync, this.refused('resume'));
    // A controller can resume the game before the browser will let audio start.
    this.current.set(this.derive());
    return resumed;
  }

  close(): Promise<void> {
    const context = this.context;
    if (context === null) return Promise.resolve();
    if (this.want === 'close') return this.pausing ?? Promise.resolve();
    this.want = 'close';
    context.removeEventListener('statechange', this.sync);
    this.current.set('closed');
    if (context.state === 'closed') return Promise.resolve();
    // A closing device inherits a pending release. Cutting it short would pop.
    if (this.cancelDelay && this.pausing) return this.pausing;
    return this.afterRelease(context);
  }

  on(fn: (state: AudioState) => void): () => void {
    return this.current.subscribe(fn);
  }

  /** Keep rendering the release behind the held game clock. A menu wake can overtake it in the same gesture. */
  private afterRelease(context: C): Promise<void> {
    if (context.state !== 'running') return this.stopClock(context);
    if (this.releaseS === 0) this.releaseS = this.fade?.(true) ?? 0;
    if (this.releaseS <= 0) return this.stopClock(context);
    const pause = this.drainOutput(context);
    this.pausing = pause;
    void pause.then(() => {
      if (this.pausing === pause) this.pausing = null;
    });
    return pause;
  }

  private drainOutput(context: C): Promise<void> {
    const drain = Math.min(
      MAX_DRAIN_S,
      Math.max(MIN_DRAIN_S, context.baseLatency || 0),
    );
    const delayMs = Math.ceil((this.releaseS + drain) * 1000);
    const quietAtS = context.currentTime + this.releaseS;
    return new Promise<void>((resolve) => {
      let lastCheckS: number | undefined;
      const check = () => {
        // The page timer can outrun the audio renderer. Give a stalled
        // device a full interval to make progress, then let shutdown finish.
        const now = context.currentTime;
        if (
          context.state === 'running' &&
          now < quietAtS &&
          now !== lastCheckS
        ) {
          lastCheckS = now;
          timer = setTimeout(check, delayMs);
          return;
        }
        this.cancelDelay = null;
        resolve(this.stopClock(context));
      };
      let timer = setTimeout(check, delayMs);
      this.cancelDelay = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }

  private cancelPause(): void {
    this.cancelDelay?.();
    this.cancelDelay = null;
    this.pausing = null;
  }

  private stopClock(context: C): Promise<void> {
    if (this.want === 'close')
      return context.close().then(() => undefined, this.refused('close'));
    this.suspending += 1;
    return context
      .suspend()
      .finally(this.answered)
      .then(this.sync, this.refused('suspend'));
  }

  /** Reads the context's state into the device's, after every change and every answer. */
  private readonly sync = (): void => {
    if (this.context?.state === 'running') {
      this.history = 'ran';
      this.fault = null;
      // A context running with no suspend in flight has done the game's resume, however it came to run (a gesture, WebKit ending an interruption).
      if (this.want === 'resume' && this.suspending === 0) {
        this.want = 'run';
        if (this.releaseS > 0) this.fade?.(false);
        this.releaseS = 0;
      }
    }
    this.current.set(this.derive());
  };

  private readonly answered = (): void => {
    this.suspending -= 1;
  };

  /** The context, unless there is none or it is closed or closing. */
  private open(): C | null {
    const context = this.context;
    if (context === null || this.want === 'close') return null;
    return context.state === 'closed' ? null : context;
  }

  private refused(call: string): (reason: unknown) => void {
    return (reason) => {
      this.fault = `${call}: ${messageOf(reason)}`;
      this.sync();
    };
  }

  private derive(): AudioState {
    const context = this.context;
    if (context === null || this.want === 'close' || context.state === 'closed')
      return 'closed';
    if (this.want === 'pause') return 'suspended';
    if (this.want === 'resume') {
      const waiting =
        this.history === 'fresh' &&
        this.suspending === 0 &&
        context.state === 'suspended';
      return waiting ? 'locked' : 'suspended';
    }
    if (context.state === 'running') return 'running';
    return this.history === 'ran' ? 'interrupted' : 'locked';
  }
}

/**
 * The page's AudioContext at interactive latency, for createAudioDevice; null
 * where the page has no Web Audio (Node, very old engines). Its constructor
 * can throw (too many contexts, no output device), which createAudioDevice
 * turns into a 'closed' device with the reason in failure.
 */
export function webAudioContext(): AudioContext | null {
  return typeof AudioContext === 'function'
    ? new AudioContext({ latencyHint: 'interactive' })
    : null;
}

/**
 * The device over the context `createContext` makes, called once, at once
 * (webAudioContext on the page, a FakeAudioContext in tests). It starts
 * 'running' when the context already runs (the page had a gesture before),
 * 'locked' otherwise, and 'closed' without a context. The mixer's optional
 * fade(true) releases the output and returns seconds to drain its chain,
 * zero when idle. A positive release gets one fade(false) when running again.
 */
export function createAudioDevice<C extends DeviceContext>(
  createContext: () => C | null,
  fade?: OutputFade,
): AudioDevice<C> {
  let context: C | null;
  try {
    context = createContext();
  } catch (error) {
    return new ContextDevice<C>(null, `createContext: ${messageOf(error)}`);
  }
  return new ContextDevice(context, null, fade);
}
