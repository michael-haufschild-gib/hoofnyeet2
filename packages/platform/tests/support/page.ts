/**
 * A page for node tests of the platform's DOM code: window and document as
 * EventTargets, animation frames the test runs by hand, localStorage that
 * can fail, media queries the test answers and changes, resize observers
 * the test fires, and safe-area insets the test sets.
 */

import { asHtml, FakeElement } from './element.ts';

/** A Storage kept in a Map; while `failure` is set every call throws it. */
export class MemoryStorage implements Storage {
  [name: string]: unknown;
  readonly items = new Map<string, string>();
  failure: Error | null = null;

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.check();
    this.items.clear();
  }

  getItem(key: string): string | null {
    this.check();
    return this.items.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.check();
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    this.check();
    this.items.set(key, value);
  }

  private check(): void {
    if (this.failure !== null) throw this.failure;
  }
}

/** A DOMException as a browser's storage throws it. */
export function domError(name: string, code = 0): Error {
  const error = new DOMException('refused', name);
  if (code !== 0) Object.defineProperty(error, 'code', { value: code });
  return error;
}

/** `event` with `fields` set on it, as a browser's event carries them. */
export function withFields<E extends Event, F extends object>(
  event: E,
  fields: F,
): E & F {
  for (const [key, value] of Object.entries(fields))
    Object.defineProperty(event, key, { value, enumerable: true });
  return event as E & F;
}

/** The document: visibility the test sets, visibilitychange, and elements the page makes. */
export class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible';

  createElement(_tagName: 'div'): HTMLElement {
    return asHtml(new FakeElement());
  }
}

/** A media query list: whether it matched when made, and its change events. */
export class FakeMediaQuery extends EventTarget {
  readonly media: string;
  readonly matches: boolean;

  constructor(media: string, matches: boolean) {
    super();
    this.media = media;
    this.matches = matches;
  }

  /** The query stops or starts matching and says so. */
  change(): void {
    this.dispatchEvent(new Event('change'));
  }
}

/** A ResizeObserver the page made: its callback, what it observes, and whether it still runs. */
export interface FakeObserver {
  readonly callback: () => void;
  readonly targets: unknown[];
  connected: boolean;
}

/** A ResizeObserver constructor recording each observer it makes in `made`. */
function observerClass(made: FakeObserver[]) {
  return class {
    readonly record: FakeObserver;

    constructor(callback: () => void) {
      this.record = { callback, targets: [], connected: true };
      made.push(this.record);
    }

    observe(target: unknown): void {
      this.record.targets.push(target);
    }

    disconnect(): void {
      this.record.connected = false;
    }
  };
}

/** The navigator: touch points, and whatever else a test adds. */
export interface FakeNavigator {
  maxTouchPoints: number;
  getGamepads?: () => (Gamepad | null)[];
  [field: string]: unknown;
}

/** A browser window for node tests. */
export class FakePage extends EventTarget {
  readonly document = new FakeDocument();
  /** What reading localStorage returns; a getter that throws stands in for a sandboxed frame. */
  storage: unknown = new MemoryStorage();
  /** Thrown by reading localStorage while set. */
  storageRefusal: Error | null = null;
  innerWidth = 1280;
  innerHeight = 720;
  devicePixelRatio = 1;
  clockMs = 0;
  /** The insets env(safe-area-inset-*) reads, in px. */
  safeArea = { top: 0, right: 0, bottom: 0, left: 0 };
  readonly visualViewport: EventTarget | null = new EventTarget();
  /** Every media query list matchMedia made, oldest first. */
  readonly queries: FakeMediaQuery[] = [];
  /** Every ResizeObserver the page made, oldest first. */
  readonly observers: FakeObserver[] = [];
  readonly ResizeObserver = observerClass(this.observers);
  readonly performance = { now: (): number => this.clockMs };
  readonly navigator: FakeNavigator = { maxTouchPoints: 0 };
  /** Media queries that match. */
  readonly matching = new Set<string>();
  private readonly requests = new Map<number, FrameRequestCallback>();
  private handles = 0;

  get localStorage(): Storage {
    if (this.storageRefusal !== null) throw this.storageRefusal;
    return this.storage as Storage;
  }

  /** The MemoryStorage behind localStorage. */
  get memory(): MemoryStorage {
    if (this.storage instanceof MemoryStorage) return this.storage;
    throw new Error('this page has no MemoryStorage');
  }

  matchMedia(query: string): FakeMediaQuery {
    const list = new FakeMediaQuery(query, this.matching.has(query));
    this.queries.push(list);
    return list;
  }

  /** The newest list matchMedia made for `media`. */
  query(media: string): FakeMediaQuery {
    const list = [...this.queries]
      .reverse()
      .find((made) => made.media === media);
    if (list === undefined) throw new Error(`no list was made for ${media}`);
    return list;
  }

  /** The padding of the safe-area probe: the insets the test set. */
  getComputedStyle(_element: HTMLElement) {
    const { top, right, bottom, left } = this.safeArea;
    return {
      paddingTop: `${top}px`,
      paddingRight: `${right}px`,
      paddingBottom: `${bottom}px`,
      paddingLeft: `${left}px`,
    };
  }

  /** Layout ran: every connected ResizeObserver hears it. */
  resized(): void {
    for (const observer of this.observers)
      if (observer.connected) observer.callback();
  }

  requestAnimationFrame(callback: FrameRequestCallback): number {
    this.handles += 1;
    this.requests.set(this.handles, callback);
    return this.handles;
  }

  cancelAnimationFrame(handle: number): void {
    this.requests.delete(handle);
  }

  /** How many frame callbacks wait for the next frame. */
  get requested(): number {
    return this.requests.size;
  }

  /** One display frame at `ms`: the callbacks requested before it run, in order. */
  frame(ms: number): void {
    this.clockMs = ms;
    const due = [...this.requests.values()];
    this.requests.clear();
    for (const callback of due) callback(ms);
  }

  /** The document turns hidden or visible and says so. */
  setVisibility(state: DocumentVisibilityState): void {
    this.document.visibilityState = state;
    this.document.dispatchEvent(new Event('visibilitychange'));
  }

  /** Fires `type` on the window with `fields` on the event. */
  fire(type: string, fields: object = {}): void {
    this.dispatchEvent(withFields(new Event(type), fields));
  }
}
