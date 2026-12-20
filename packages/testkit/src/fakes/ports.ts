/**
 * Fakes of @kiln/core's device ports: FakeFrames (FramePort), FakeLifecycle
 * (LifecyclePort), FakeViewport (ViewportPort), FakeInput (InputPort),
 * FakeKv (KvPort), FakeHaptics (HapticsPort) and FakeCaps (CapsPort). A
 * test drives each by hand, so host and platform code runs in node without
 * a page.
 */

import type {
  CapsPort,
  FramePort,
  GestureKind,
  HapticsPort,
  InputPort,
  Insets,
  KvPort,
  KvWrite,
  LifecycleEvent,
  LifecyclePort,
  ViewportInfo,
  ViewportPort,
  Visibility,
} from '../../../core/src/index.ts';

/**
 * The listeners of one fake event, called in subscription order. Ending a
 * subscription takes effect at once, even during a round; a listener that
 * throws stops the round and the throw reaches the test.
 */
class Listeners<T extends unknown[]> {
  private list: readonly ((...args: T) => void)[] = [];

  get size(): number {
    return this.list.length;
  }

  add(fn: (...args: T) => void): () => void {
    this.list = [...this.list, fn];
    return () => {
      this.list = this.list.filter((listener) => listener !== fn);
    };
  }

  emit(...args: T): void {
    for (const fn of this.list) if (this.list.includes(fn)) fn(...args);
  }
}

/**
 * The FramePort fake: a page clock in ms and display frames that come only
 * when the test calls frame().
 */
export class FakeFrames implements FramePort {
  /** Set to drive individual presentation steps on a held clock. */
  holding = false;
  /** The page clock, in ms. */
  ms: number;
  private readonly listeners = new Listeners<[ms: number]>();

  /** A page whose clock reads `startMs`. */
  constructor(startMs = 0) {
    this.ms = startMs;
  }

  /** How many frame listeners there are; with none, a page requests no frames. */
  get listening(): number {
    return this.listeners.size;
  }

  now(): number {
    return this.ms;
  }

  onFrame(fn: (ms: number) => void): () => void {
    return this.listeners.add(fn);
  }

  /** One display frame stamped `ms` (default: one 60 Hz frame on): the clock moves there, then every listener runs. */
  frame(ms = this.ms + 1000 / 60): void {
    if (!(ms >= this.ms))
      throw new RangeError(
        `[AGENT FIX]: FakeFrames.frame(${ms}) is before the clock (${this.ms}); frame stamps only move forward.`,
      );
    this.ms = ms;
    this.listeners.emit(ms);
  }
}

/** The LifecyclePort fake: a visible page whose lifecycle events the test sends. */
export class FakeLifecycle implements LifecyclePort {
  visibility: Visibility = 'visible';
  private readonly listeners = new Listeners<[event: LifecycleEvent]>();

  on(fn: (event: LifecycleEvent) => void): () => void {
    return this.listeners.add(fn);
  }

  /**
   * Delivers `event` to every listener, the visibility updated first:
   * 'hidden' and 'pagehide' hide the page, 'visible' and 'restored' show it.
   */
  emit(event: LifecycleEvent): void {
    if (event === 'hidden' || event === 'pagehide') this.visibility = 'hidden';
    if (event === 'visible' || event === 'restored')
      this.visibility = 'visible';
    this.listeners.emit(event);
  }
}

/** No safe-area insets. */
const NO_INSETS: Insets = Object.freeze({
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
});

/** The ViewportPort fake: a container the test resizes. */
export class FakeViewport implements ViewportPort {
  private info: ViewportInfo;
  private readonly listeners = new Listeners<[viewport: ViewportInfo]>();

  /** A container of `info`, by default 1280 × 720 CSS px at DPR 1 with no insets. */
  constructor(info: Partial<ViewportInfo> = {}) {
    this.info = Object.freeze({
      width: 1280,
      height: 720,
      dpr: 1,
      safe: NO_INSETS,
      ...info,
    });
  }

  get(): ViewportInfo {
    return this.info;
  }

  subscribe(fn: (viewport: ViewportInfo) => void): () => void {
    return this.listeners.add(fn);
  }

  /** Applies `change` to the viewport (a resize, a rotation, a new DPR) and tells every subscriber. */
  resize(change: Partial<ViewportInfo>): void {
    this.info = Object.freeze({ ...this.info, ...change });
    this.listeners.emit(this.info);
  }
}

/**
 * The InputPort fake for actions `A`: presses, bare gestures and pause keys
 * the test makes, delivered as the platform delivers them.
 */
export class FakeInput<A = unknown> implements InputPort<A> {
  private readonly gestures = new Listeners<[kind: GestureKind]>();
  protected readonly actions = new Listeners<[action: A, eventMs: number]>();
  private readonly pauses = new Listeners<[]>();

  onGesture(fn: (kind: GestureKind) => void): () => void {
    return this.gestures.add(fn);
  }

  onAction(fn: (action: A, eventMs: number) => void): () => void {
    return this.actions.add(fn);
  }

  onPause(fn: () => void): () => void {
    return this.pauses.add(fn);
  }

  /** The player presses `action` at `atMs`: the gesture listeners run first, then the action listeners. */
  press(action: A, atMs: number, kind: GestureKind = 'pointerdown'): void {
    this.gestures.emit(kind);
    this.actions.emit(action, atMs);
  }

  /** A gesture that maps to no action, such as a tap outside every zone. */
  gesture(kind: GestureKind): void {
    this.gestures.emit(kind);
  }

  /** The player presses a pause key: its keydown gesture, then the pause listeners. */
  pause(): void {
    this.gestures.emit('keydown');
    this.pauses.emit();
  }
}

/**
 * The KvPort fake: text kept in a Map. While `writes` is not 'ok', set()
 * and remove() store nothing and answer it; while it is 'blocked' or
 * 'unavailable', get() reads nothing too.
 */
export class FakeKv implements KvPort {
  /** What is stored, by key. */
  readonly stored = new Map<string, string>();
  /** How every write goes. */
  writes: KvWrite = 'ok';
  private readonly listeners = new Listeners<
    [key: string, text: string | null]
  >();

  /** A store holding `entries`. */
  constructor(entries: Readonly<Record<string, string>> = {}) {
    for (const [key, text] of Object.entries(entries))
      this.stored.set(key, text);
  }

  get(
    key: string,
    failed?: (reason: Exclude<KvWrite, 'ok'>) => void,
  ): string | null {
    if (this.writes === 'blocked' || this.writes === 'unavailable') {
      failed?.(this.writes);
      return null;
    }
    return this.stored.get(key) ?? null;
  }

  set(key: string, text: string): KvWrite {
    if (this.writes === 'ok') this.stored.set(key, text);
    return this.writes;
  }

  remove(key: string): KvWrite {
    if (this.writes === 'ok') this.stored.delete(key);
    return this.writes;
  }

  watch(fn: (key: string, text: string | null) => void): () => void {
    return this.listeners.add(fn);
  }

  /** Another tab stores `text` under `key` (null removes it); then every watcher is told. */
  external(key: string, text: string | null): void {
    if (text === null) this.stored.delete(key);
    else this.stored.set(key, text);
    this.listeners.emit(key, text);
  }
}

/** The HapticsPort fake: it records every pulse. */
export class FakeHaptics implements HapticsPort {
  /** Every pattern pulsed, oldest first. */
  readonly pulses: (number | readonly number[])[] = [];

  pulse(pattern: number | readonly number[]): void {
    this.pulses.push(pattern);
  }
}

/** The CapsPort fake: a desktop by default (fine pointer, no touch, no vibration, full motion), or the caps given. */
export class FakeCaps implements CapsPort {
  readonly pointer: CapsPort['pointer'];
  readonly touchPoints: number;
  readonly platform: string;
  readonly vibration: CapsPort['vibration'];
  readonly motion: CapsPort['motion'];

  constructor(caps: Partial<CapsPort> = {}) {
    this.pointer = caps.pointer ?? 'fine';
    this.touchPoints = caps.touchPoints ?? 0;
    this.platform = caps.platform ?? 'MacIntel';
    this.vibration = caps.vibration ?? 'none';
    this.motion = caps.motion ?? 'full';
  }
}
