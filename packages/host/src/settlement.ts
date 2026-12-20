import { type SaveSchema, signal } from '@kiln/core';
import { openStore, type Platform } from '@kiln/platform';

/** Coalesce by default, commit immediately with optional recovery, or keep a fresh save for this run only. */
export type BankPolicy<T> =
  | 'session'
  | 'immediate'
  | { readonly afterFailure: (before: T, held: T, latest: T) => T };

/** Even opening a store can migrate a save and subscribe to other tabs, so a session never opens one. */
export function openRunBank<T>(
  schema: SaveSchema<T>,
  policy: BankPolicy<T> | undefined,
  platform: Platform,
) {
  const session = policy === 'session';
  const store = session
    ? null
    : openStore(schema, platform.kv, platform.lifecycle);
  const save = signal(store ? store.read() : schema.fresh());
  const stop = store?.external((value) => save.set(value));
  return {
    save,
    session,
    settle(replay: boolean, bank: (current: T) => T) {
      if (!store || replay) return save.set(bank(save.get()));
      if (policy) {
        store.commit(
          bank,
          typeof policy === 'object' ? policy.afterFailure : undefined,
        );
        save.set(store.read());
        return;
      }
      const next = bank(save.get());
      save.set(next);
      store.write(next);
    },
    flush: () => store?.flush(),
    close() {
      store?.close();
      stop?.();
    },
  };
}
