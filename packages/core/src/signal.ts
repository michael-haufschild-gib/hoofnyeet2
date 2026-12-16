/**
 * Signals: a current value that tells its subscribers when it changes. The
 * host publishes run status, UI snapshots, saves and layout through them;
 * React reads them with useSyncExternalStore.
 */

import { settleAll } from './settle.ts';

/** A value to read now and to watch for changes. */
export interface Signal<T> {
  /** The current value. */
  get(): T;
  /**
   * Calls `listener` with each new value (not the current one); the
   * returned function unsubscribes, effective at once.
   */
  subscribe(listener: (value: T) => void): () => void;
}

/** A Signal its owner can write. Hand out the Signal type alone. */
export interface SignalSource<T> extends Signal<T> {
  /** Stores `value`; when it differs from the current one, tells every subscriber. */
  set(value: T): void;
}

/** One subscription; `live` turns false when it is cancelled. */
interface Subscription<T> {
  readonly listener: (value: T) => void;
  live: boolean;
}

/**
 * A signal holding `initial`. set() notifies only when `equals` (default
 * Object.is) says the value changed. Listeners run in subscription order;
 * one that throws does not stop the others, and its error is rethrown once
 * all have run. A set() made by a listener notifies everyone with the newer
 * value, and the older round stops, so no listener sees a stale value last.
 */
export function signal<T>(
  initial: T,
  equals: (a: T, b: T) => boolean = Object.is,
): SignalSource<T> {
  let value = initial;
  let version = 0;
  let subscriptions: readonly Subscription<T>[] = [];
  const notify = (round: number) => {
    settleAll(
      subscriptions,
      (subscription) => {
        if (subscription.live && version === round)
          subscription.listener(value);
      },
      'signal listeners',
    );
  };
  return {
    get: () => value,
    subscribe(listener) {
      const subscription: Subscription<T> = { listener, live: true };
      subscriptions = [...subscriptions, subscription];
      return () => {
        subscription.live = false;
        subscriptions = subscriptions.filter((s) => s !== subscription);
      };
    },
    set(next) {
      if (equals(value, next)) return;
      value = next;
      version += 1;
      notify(version);
    },
  };
}
