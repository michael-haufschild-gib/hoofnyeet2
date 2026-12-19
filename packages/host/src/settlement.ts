import type { SignalSource } from '@kiln/core';
import type { SaveStore } from '@kiln/platform';

/** Coalescing is the default. Immediate banking can also reconcile peer saves after a failed write. */
export type BankPolicy<T> =
  | 'immediate'
  | { readonly afterFailure: (before: T, held: T, latest: T) => T };

/** A replay has no writable store. A live settlement publishes exactly what the store retained. */
export function settleSave<T>(
  store: SaveStore<T> | null,
  save: SignalSource<T>,
  policy: BankPolicy<T> | undefined,
  bank: (current: T) => T,
) {
  if (store && policy) {
    store.commit(
      bank,
      policy === 'immediate' ? undefined : policy.afterFailure,
    );
    save.set(store.read());
    return;
  }
  const next = bank(save.get());
  save.set(next);
  store?.write(next);
}
