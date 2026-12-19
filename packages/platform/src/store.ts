/**
 * openStore: a game's save, read once through a KvPort and kept in memory,
 * written back coalesced, flushed when the page hides, and kept in step
 * with the other tabs of the same game.
 */

import {
  type DecodedSave,
  decodeSave,
  encodeSave,
  type KvPort,
  type KvWrite,
  type LifecycleEvent,
  type LifecyclePort,
  type SaveSchema,
} from '@kiln/core';
import { Listeners } from './listeners.ts';

/** How long, in ms, a store gathers writes after storing one before it stores the newest. */
export const STORE_QUIET_MS = 500;

type Recovery<T> = (before: T, held: T, latest: T) => T;

/** A game's save, open for the page's life. */
export interface SaveStore<T> {
  /** What the store found when it opened, and where: show the player a 'newer' or 'corrupt' save. */
  readonly opened: DecodedSave<T>;
  /** The save now: the newest written here or adopted from another tab. */
  read(): T;
  /**
   * Makes `value` the save. Stored at once when nothing was stored in the
   * last STORE_QUIET_MS, else when that quiet time ends (or at flush());
   * returns how the newest storing went, 'ok' before any. While storage
   * fails the save lives on in memory. A store that opened on a newer
   * build's save, or heard another tab store one, never writes over it and
   * answers 'blocked', as a closed store does.
   */
  write(value: T): KvWrite;
  /**
   * Rechecks storage for missed changes, applies one edit and stores it
   * immediately. Use for a checkpoint or setting that depends on an
   * up-to-date save. On a failed write, `recover` can reconcile the last
   * stored save, the edit held in memory and another tab's new save.
   */
  commit(edit: (current: T) => T, recover?: Recovery<T>): KvWrite;
  /** Stores a write still waiting for its quiet time to end. */
  flush(): void;
  /**
   * Calls `fn` with each save another tab stores (or this page finds on
   * coming back, for the events it missed while frozen), after read()
   * returns it. A write of this page still waiting wins: it is stored
   * instead, and the other tab adopts it in turn. A newer build's save is
   * never adopted and drops the waiting write.
   */
  external(fn: (value: T) => void): () => void;
  /**
   * Flushes, then stops listening to the page and the other tabs and ends
   * writing: later writes stay in memory, store nothing and answer 'blocked'.
   */
  close(): void;
}

/**
 * Whether a store may write: 'newer' once it has seen a newer build's save
 * under the key, 'closed' after close().
 */
type Writing = 'open' | 'newer' | 'closed';

/** One opened save. */
class Opened<T> implements SaveStore<T> {
  readonly opened: DecodedSave<T>;
  private value: T;
  /** The text this store last read under the key or stored there. */
  private stored: string | null;
  private status: KvWrite = 'ok';
  private pending = false;
  private recovery?: Recovery<T>;
  private writing: Writing;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly listeners = new Listeners<[value: T]>('save listeners');
  private readonly ends: readonly (() => void)[];
  private readonly schema: SaveSchema<T>;
  private readonly kv: KvPort;

  constructor(schema: SaveSchema<T>, kv: KvPort, life: LifecyclePort) {
    this.schema = schema;
    this.kv = kv;
    this.stored = kv.get(schema.key);
    this.opened = this.decode(this.stored);
    this.value = this.opened.value;
    this.writing = isNewer(this.opened) ? 'newer' : 'open';
    this.ends = [
      life.on((event) => this.lifecycle(event)),
      kv.watch((key) => {
        // An event can arrive after another writer replaced or removed its value.
        if (key === schema.key) this.refresh();
      }),
    ];
    if (this.opened.from === 'migrated' || this.opened.from === 'legacy')
      this.store();
  }

  read(): T {
    return this.value;
  }

  write(value: T): KvWrite {
    this.recovery = undefined;
    this.value = value;
    if (this.writing !== 'open') return 'blocked';
    if (this.timer === null) return this.store();
    this.pending = true;
    return this.status;
  }

  commit(edit: (current: T) => T, recover?: Recovery<T>): KvWrite {
    const read = this.writing === 'open' ? this.refresh() : 'blocked';
    this.value = edit(this.value);
    if (this.writing !== 'open') return 'blocked';
    this.pending = false;
    const result = read === 'ok' ? this.store() : read;
    this.recovery = result === 'ok' ? undefined : recover;
    return result;
  }

  flush(): void {
    if (this.pending) this.store();
  }

  external(fn: (value: T) => void): () => void {
    return this.listeners.add(fn);
  }

  close(): void {
    this.flush();
    this.writing = 'closed';
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    for (const end of this.ends) end();
  }

  /** The save in `text` under the key, the legacy keys read only when it is null. */
  private decode(text: string | null): DecodedSave<T> {
    const { schema, kv } = this;
    return decodeSave(schema, (key) =>
      key === schema.key ? text : kv.get(key),
    );
  }

  /** Stores the save now unless the key already holds it, and starts the quiet time. */
  private store(): KvWrite {
    this.pending = false;
    const text = encodeSave(this.schema, this.value);
    if (text === this.stored) return this.status;
    // A timer or pagehide can flush before a newer build's event arrives.
    const latest = this.kv.get(this.schema.key);
    if (
      latest !== null &&
      latest !== this.stored &&
      this.blockedBy(this.decode(latest))
    )
      return 'blocked';
    this.status = this.kv.set(this.schema.key, text);
    if (this.status === 'ok') this.stored = text;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.quietEnded(), STORE_QUIET_MS);
    return this.status;
  }

  private quietEnded(): void {
    this.timer = null;
    this.flush();
  }

  private lifecycle(event: LifecycleEvent): void {
    if (event === 'hidden' || event === 'pagehide') this.flush();
    if (event === 'visible' || event === 'restored') this.refresh();
  }

  private refresh(): KvWrite {
    // A refused read is no evidence that another tab removed the save.
    let status: KvWrite = 'ok';
    const text = this.kv.get(this.schema.key, (reason) => {
      status = reason;
    });
    if (status === 'ok') this.changed(text);
    return status;
  }

  private blockedBy(found: DecodedSave<T>): boolean {
    if (!isNewer(found)) return false;
    this.writing = 'newer';
    this.pending = false;
    return true;
  }

  /** Another tab left `text` under the key. */
  private changed(text: string | null): void {
    if (text === this.stored) return;
    const found = this.decode(text);
    if (this.blockedBy(found)) return;
    const before = this.stored;
    this.stored = text;
    if (this.pending) {
      this.store();
      return;
    }
    if (found.from === 'fresh' && found.why !== 'empty') return;
    this.value =
      this.recovery && found.from !== 'fresh'
        ? this.recovery(this.decode(before).value, this.value, found.value)
        : found.value;
    if (this.value === found.value) this.recovery = undefined;
    this.listeners.emit(this.value);
  }
}

/** True for a save a newer build wrote, which this build must never write over. */
function isNewer<T>(found: DecodedSave<T>): boolean {
  return found.from === 'fresh' && found.why === 'newer';
}

/**
 * Opens the save of `schema` in `kv`: decoded at once (a 'migrated' or
 * 'legacy' save is written back under the schema's key then; legacy keys
 * are never written), and flushed on every 'hidden' and 'pagehide' of
 * `life`. The schema's checks throw as decodeSave's do.
 */
export function openStore<T>(
  schema: SaveSchema<T>,
  kv: KvPort,
  life: LifecyclePort,
): SaveStore<T> {
  return new Opened(schema, kv, life);
}
