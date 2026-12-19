/**
 * The KvPort on localStorage: reads and writes that never throw, each
 * failure classified, and other tabs' changes through storage events.
 */

import {
  err,
  type KvPort,
  type KvWrite,
  ok,
  type Result,
  type Scope,
} from '@kiln/core';
import { Listeners, rethrowAll, withError } from './listeners.ts';

/** What the store reads from the page: its localStorage and storage events. */
export type KvPage = Pick<
  Window,
  'localStorage' | 'addEventListener' | 'removeEventListener'
>;

/** Why a storage call failed. */
type KvFailure = Exclude<KvWrite, 'ok'>;

/** The DOMException names and legacy codes of a full store. */
const QUOTA_NAMES = new Set([
  'QuotaExceededError',
  'NS_ERROR_DOM_QUOTA_REACHED',
]);
const QUOTA_CODES = new Set([22, 1014]);

/**
 * 'quota' for a full store; 'blocked' for anything else a storage call
 * throws (a SecurityError in a sandboxed frame or with storage turned off,
 * or an engine's own refusal).
 */
export function kvFailureOf(error: unknown): 'quota' | 'blocked' {
  const name: unknown =
    typeof error === 'object' && error !== null
      ? Reflect.get(error, 'name')
      : null;
  const code: unknown =
    typeof error === 'object' && error !== null
      ? Reflect.get(error, 'code')
      : null;
  if (typeof name === 'string' && QUOTA_NAMES.has(name)) return 'quota';
  return typeof code === 'number' && QUOTA_CODES.has(code)
    ? 'quota'
    : 'blocked';
}

/** What `call` returns, or how it failed. */
function attempt<V>(call: () => V): Result<V, KvFailure> {
  try {
    return ok(call());
  } catch (error) {
    return err(kvFailureOf(error));
  }
}

/** True for an object with Storage's methods. */
function isStorage(value: unknown): value is Storage {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'getItem') === 'function' &&
    typeof Reflect.get(value, 'setItem') === 'function'
  );
}

/** The page's localStorage, or why there is none: reading it alone can throw. */
function openStorage(page: KvPage): Result<Storage, KvFailure> {
  const found = attempt((): unknown => page.localStorage);
  if (!found.ok) return found;
  return isStorage(found.value) ? ok(found.value) : err('unavailable');
}

/** localStorage behind the KvPort contract. */
class WebKv implements KvPort {
  private readonly storage: Result<Storage, KvFailure>;
  private readonly known = new Set<string>();
  private readonly listeners = new Listeners<
    [key: string, text: string | null]
  >('storage watchers');

  constructor(page: KvPage, scope: Scope) {
    this.storage = openStorage(page);
    const changed = (event: StorageEvent) => this.changed(event);
    page.addEventListener('storage', changed);
    scope.onDispose(() => page.removeEventListener('storage', changed));
  }

  get(key: string, failed?: (reason: KvFailure) => void): string | null {
    this.known.add(key);
    const { storage } = this;
    const read = storage.ok
      ? attempt(() => storage.value.getItem(key))
      : storage;
    if (read.ok) return read.value;
    failed?.(read.error);
    return null;
  }

  set(key: string, text: string): KvWrite {
    this.known.add(key);
    return this.change((storage) => storage.setItem(key, text));
  }

  remove(key: string): KvWrite {
    this.known.add(key);
    return this.change((storage) => storage.removeItem(key));
  }

  watch(fn: (key: string, text: string | null) => void): () => void {
    return this.listeners.add(fn);
  }

  private change(call: (storage: Storage) => void): KvWrite {
    const { storage } = this;
    if (!storage.ok) return storage.error;
    const done = attempt(() => call(storage.value));
    return done.ok ? 'ok' : done.error;
  }

  /**
   * Another tab's change to localStorage (sessionStorage's are ignored). A
   * clear() names no key, so every key this page has used is reported
   * removed.
   */
  private changed(event: StorageEvent): void {
    const { storage } = this;
    if (!storage.ok || event.storageArea !== storage.value) return;
    if (event.key !== null) {
      this.listeners.emit(event.key, event.newValue);
      return;
    }
    let errors: unknown[] | null = null;
    for (const key of this.known) {
      try {
        this.listeners.emit(key, null);
      } catch (error) {
        errors = withError(errors, error);
      }
    }
    rethrowAll(errors, 'storage watchers');
  }
}

/** The page's localStorage as a KvPort, watching other tabs until `scope` ends. */
export function webKv(page: KvPage, scope: Scope): KvPort {
  return new WebKv(page, scope);
}
