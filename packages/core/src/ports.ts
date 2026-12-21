/**
 * The device ports (design §3.9-3.12): what the page offers a game, as
 * interfaces without DOM types, so core, the host and node tests can name
 * them. @kiln/platform implements them on the page; @kiln/testkit fakes
 * each one. Every subscription returns the function that ends it.
 */

/** Display frames, and the clock their stamps and input event stamps share. */
export interface FramePort {
  /** True while driving exact frames by hand. Every requested step must paint. */
  readonly holding?: boolean;
  /** Milliseconds now on the page clock (performance.now()): the time line of frame stamps and of Event.timeStamp. */
  now(): number;
  /**
   * Calls `fn` once per display frame with the frame's stamp (ms, on now()'s
   * time line), from the next frame on. Frames stop while the page is hidden
   * and while nothing listens. The next frame is requested before listeners
   * run, so a listener that throws stops no frames.
   */
  onFrame(fn: (ms: number) => void): () => void;
}

/** Whether the page can be seen. */
export type Visibility = 'visible' | 'hidden';

/**
 * A change in the page's life: 'hidden' and 'visible' (the document's
 * visibility), 'blur' and 'focus' (the window's), 'pagehide' (the page is
 * unloading or entering the back-forward cache) and 'restored' (pageshow
 * with persisted set: back from that cache, timers and audio suspended
 * meanwhile).
 */
export type LifecycleEvent =
  | 'hidden'
  | 'visible'
  | 'blur'
  | 'focus'
  | 'pagehide'
  | 'restored';

/** The page's lifecycle, which the host pauses, settles and resumes runs by. */
export interface LifecyclePort {
  /** The document's visibility now. */
  readonly visibility: Visibility;
  /** Calls `fn` with each lifecycle change, in the order the page reports them. */
  on(fn: (event: LifecycleEvent) => void): () => void;
}

/** Distances in from each edge, in CSS px. */
export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** The game's container as laid out now. */
export interface ViewportInfo {
  /** Width in CSS px. */
  readonly width: number;
  /** Height in CSS px. */
  readonly height: number;
  /** Device pixels per CSS px. */
  readonly dpr: number;
  /** The safe-area insets (notch, home indicator, rounded corners) that fall inside the container. */
  readonly safe: Insets;
}

/** The container's size, pixel ratio and safe area, watched. */
export interface ViewportPort {
  /** The viewport now. */
  get(): ViewportInfo;
  /**
   * Calls `fn` with each new viewport (not the current one), at most once
   * per frame however many resize, rotate or ratio changes it folds.
   */
  subscribe(fn: (viewport: ViewportInfo) => void): () => void;
}

/**
 * The DOM event a gesture came from. The ones a browser counts as user
 * activation, which audio unlock needs: pointerdown (retried on pointerup),
 * touchend, click and keydown.
 */
export type GestureKind =
  | 'pointerdown'
  | 'pointerup'
  | 'touchend'
  | 'click'
  | 'keydown';

/** The player's input, mapped from keys and touch zones to actions `A`. */
export interface InputPort<A> {
  /**
   * Calls `fn` inside the DOM handler of every gesture, before any action
   * it maps to, so audio can unlock synchronously.
   */
  onGesture(fn: (kind: GestureKind) => void): () => void;
  /**
   * Calls `fn` with each action the player presses and the event's stamp
   * (Event.timeStamp, on FramePort.now()'s time line). Key repeats never
   * press.
   */
  onAction(fn: (action: A, eventMs: number) => void): () => void;
  /** Calls `fn` when the player presses a pause key of the game's action map. */
  onPause(fn: () => void): () => void;
}

/**
 * How a storage write went: 'ok'; 'quota' (the store is full); 'blocked'
 * (the browser refuses storage: private mode, a sandboxed frame, storage
 * turned off); 'unavailable' (no storage at all, so nothing outlives the
 * page).
 */
export type KvWrite = 'ok' | 'quota' | 'blocked' | 'unavailable';

/** Text stored by key that outlives the page (localStorage on the web). */
export interface KvPort {
  /** The text under `key` or null if absent or unreadable. Reports a refused read to `failed`. Never throws. */
  get(
    key: string,
    failed?: (reason: Exclude<KvWrite, 'ok'>) => void,
  ): string | null;
  /** Stores `text` under `key`. Never throws. */
  set(key: string, text: string): KvWrite;
  /** Deletes what is stored under `key`. Never throws. */
  remove(key: string): KvWrite;
  /**
   * Calls `fn` when another tab changes a key: the key and its new text, or
   * null when it was removed. Never for this page's own writes.
   */
  watch(fn: (key: string, text: string | null) => void): () => void;
}

/** Vibration, where the device has it (CapsPort.vibration). */
export interface HapticsPort {
  /**
   * Vibrates for `pattern` ms, or on and off by turns in ms ([on, off, on]),
   * replacing a pulse still running; 0 stops one. Does nothing without
   * vibration or before the player's first gesture.
   */
  pulse(pattern: number | readonly number[]): void;
}

/** System heat advisory supplied by an installed player, when available. */
export type ThermalState =
  | 'unknown'
  | 'nominal'
  | 'fair'
  | 'moderate'
  | 'serious'
  | 'critical';

/** What the device is and can do, read once when the platform starts. */
export interface CapsPort {
  /** The primary pointer by the (pointer: …) media queries; 'unknown' when none of them matches. */
  readonly pointer: 'coarse' | 'fine' | 'none' | 'unknown';
  /** navigator.maxTouchPoints: 0 without touch. iPadOS reports more than 1 while claiming a Mac. */
  readonly touchPoints: number;
  /** navigator.platform as the browser reports it ('MacIntel' on a Mac and on iPadOS); '' when hidden. */
  readonly platform: string;
  /** Whether HapticsPort.pulse can vibrate this device. */
  readonly vibration: 'supported' | 'none';
  /** The (prefers-reduced-motion) preference. */
  readonly motion: 'full' | 'reduced';
}
