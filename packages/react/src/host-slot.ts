/**
 * The page's one host, kept while React mounts and unmounts what holds it.
 * StrictMode's second mount, Fast Refresh re-running effects and HMR
 * re-running a module all let go and take hold again within one turn, so
 * the last holder's release disposes the host only when nobody holds it by
 * the next microtask: the renderer and the audio context outlive them.
 * DOM-free: the container and the host are type parameters, so node tests
 * hold plain objects.
 */

/** Where the page's host stands: none yet, being made, made, not makeable here, or failed. */
export type SlotState<H> =
  | { readonly kind: 'idle' | 'booting' | 'unsupported' }
  | { readonly kind: 'ready'; readonly host: H }
  | { readonly kind: 'failed'; readonly error: Error };

/** Makes the page's host in `container`; 'unsupported' when the page cannot run one (no WebGL2). */
export type HostMaker<C, H> = (container: C) => Promise<H | 'unsupported'>;

/** The page's host and the container it draws in, shared by every holder. */
export interface HostSlot<C, H> {
  /** The state now: the same object until it changes. */
  readonly get: () => SlotState<H>;
  /** Calls `fn` after every change of state; the returned function unsubscribes. */
  readonly subscribe: (fn: () => void) => () => void;
  /**
   * Holds the host, first making it with `create` in a fresh container when
   * there is none (a failed or unsupported one is made again only after
   * every holder let go, and a failure nobody held for is dropped). The
   * returned function lets go, once.
   */
  readonly hold: (create: HostMaker<C, H>) => () => void;
  /** The container `host` draws in, or null when `host` is not this slot's ready host. */
  readonly containerOf: (host: H) => C | null;
}

const IDLE: SlotState<never> = Object.freeze({ kind: 'idle' });
const BOOTING: SlotState<never> = Object.freeze({ kind: 'booting' });
const UNSUPPORTED: SlotState<never> = Object.freeze({ kind: 'unsupported' });

/** The members a slot kept from an earlier run of this module must still have. */
const SLOT_MEMBERS = ['get', 'subscribe', 'hold', 'containerOf'] as const;

/** One page's slot; its members are arrow functions, so React can hold them unbound. */
class Slot<C, H extends { dispose(): void }> implements HostSlot<C, H> {
  private state: SlotState<H> = IDLE;
  private container: C | null = null;
  private holders = 0;
  private listeners: readonly (() => void)[] = [];
  private readonly make: () => C;

  constructor(make: () => C) {
    this.make = make;
  }

  readonly get = (): SlotState<H> => this.state;

  readonly subscribe = (fn: () => void): (() => void) => {
    this.listeners = [...this.listeners, fn];
    return () => {
      this.listeners = this.listeners.filter((listener) => listener !== fn);
    };
  };

  readonly hold = (create: HostMaker<C, H>): (() => void) => {
    this.holders += 1;
    if (this.state.kind === 'idle') this.boot(create);
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      this.release();
    };
  };

  readonly containerOf = (host: H): C | null =>
    this.state.kind === 'ready' && this.state.host === host
      ? this.container
      : null;

  /** Makes the host in a fresh container; a synchronous throw of `create` fails it as a rejection would. */
  private boot(create: HostMaker<C, H>): void {
    const container = this.make();
    this.container = container;
    this.set(BOOTING);
    new Promise<H | 'unsupported'>((resolve) => {
      resolve(create(container));
    }).then(
      (made) => this.made(made),
      (reason: unknown) => this.failed(reason),
    );
  }

  /** A host made after every holder let go is disposed at once: nobody will show it. */
  private made(made: H | 'unsupported'): void {
    if (made === 'unsupported') {
      this.container = null;
      this.set(UNSUPPORTED);
    } else if (this.holders > 0) {
      this.set({ kind: 'ready', host: made });
    } else {
      this.container = null;
      this.set(IDLE);
      made.dispose();
    }
  }

  /**
   * The failure stays until every holder let go, so the next one to render
   * sees it too. One that comes after they all let go leaves the slot idle:
   * useHost throws a failure during render, before its effect could hold
   * and let go again, so nothing would ever clear it. The next holder makes
   * the host again, and meets the failure itself if it recurs.
   */
  private failed(reason: unknown): void {
    this.container = null;
    if (this.holders === 0) {
      this.set(IDLE);
      return;
    }
    const error =
      reason instanceof Error
        ? reason
        : new Error(`making the page's host failed: ${String(reason)}`);
    this.set({ kind: 'failed', error });
  }

  private release(): void {
    this.holders -= 1;
    if (this.holders === 0) queueMicrotask(() => this.letGo());
  }

  /** Runs a microtask after the last release: a holder back by then (a remount) keeps the host. */
  private letGo(): void {
    const state = this.state;
    if (this.holders > 0 || state.kind === 'booting') return;
    this.container = null;
    this.set(IDLE);
    if (state.kind === 'ready') state.host.dispose();
  }

  private set(next: SlotState<H>): void {
    if (next === this.state) return;
    this.state = next;
    for (const fn of this.listeners) fn();
  }
}

/** True for a slot an earlier run of this module kept: it has every member, each a function. */
function isSlot<C, H>(value: unknown): value is HostSlot<C, H> {
  return (
    typeof value === 'object' &&
    value !== null &&
    SLOT_MEMBERS.every((name) => typeof Reflect.get(value, name) === 'function')
  );
}

/** The key the slot is kept under in a module's HMR data. */
const KEPT = 'kiln:page-host';

/**
 * The slot kept in `data` (a module's import.meta.hot.data, which outlives
 * the module's re-runs), made and kept there on the first call; a slot of
 * its own when `data` is not an object (no HMR: production, node). Only
 * this function writes the key, so what it finds there is a slot of this
 * page.
 */
export function keptSlot<C, H extends { dispose(): void }>(
  data: unknown,
  make: () => C,
): HostSlot<C, H> {
  const store = typeof data === 'object' && data !== null ? data : null;
  const kept: unknown = store === null ? undefined : Reflect.get(store, KEPT);
  if (isSlot<C, H>(kept)) return kept;
  const slot = new Slot<C, H>(make);
  if (store !== null) Reflect.set(store, KEPT, slot);
  return slot;
}
