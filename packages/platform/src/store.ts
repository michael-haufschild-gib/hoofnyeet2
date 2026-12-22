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
  /** Stores a waiting write or retries a failed save against the current key. */
  flush(): void;
  /**
   * Calls `fn` with each save another tab stores (or this page finds on
   * coming back, for the events it missed while frozen), after read()
   * returns it. A direct write waiting for its first attempt wins over
   * another tab. Failed attempts and migrations yield to the peer save
   * unless a commit can reconcile it. A newer build always blocks writes.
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

// A legacy writer can change the save while the primary key stays empty.
interface StoredSource {
  readonly key: string;
  readonly text: string | null;
}

function needsUpgrade<T>(found: DecodedSave<T>): boolean {
  return found.from === 'migrated' || found.from === 'legacy';
}

/** One opened save. */
class Opened<T> implements SaveStore<T> {
  readonly opened: DecodedSave<T>;
  private value: T;
  /** The last confirmed source, absent until storage answers a read. */
  private stored?: StoredSource;
  private status: KvWrite = 'ok';
  private pending: 'write' | 'reconcile' | 'upgrade' | null = null;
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
    const { status, source } = this.inspect();
    if (status === 'ok') this.stored = source;
    this.opened = this.decode(this.stored);
    this.value = this.opened.value;
    this.writing = isNewer(this.opened) ? 'newer' : 'open';
    this.ends = [
      life.on((event) => this.lifecycle(event)),
      kv.watch((key) => {
        // An event can arrive after another writer replaced or removed its value.
        if (this.watches(key)) this.refresh();
      }),
    ];
    if (needsUpgrade(this.opened)) {
      this.pending = 'upgrade';
      this.store();
    }
  }

  read(): T {
    return this.value;
  }

  write(value: T): KvWrite {
    this.recovery = undefined;
    this.value = value;
    if (this.writing !== 'open') return 'blocked';
    this.pending = this.stored ? 'write' : 'reconcile';
    if (this.timer === null) return this.store();
    if (this.status !== 'ok' && this.matches(encodeSave(this.schema, value)))
      return this.store();
    return this.status;
  }

  commit(edit: (current: T) => T, recover?: Recovery<T>): KvWrite {
    const read = this.writing === 'open' ? this.refresh() : 'blocked';
    this.value = edit(this.value);
    if (this.writing !== 'open') return 'blocked';
    this.pending = 'reconcile';
    this.recovery = recover;
    return this.store(read);
  }

  flush(): void {
    if (this.pending) this.store('ok', this.status === 'ok');
  }

  external(fn: (value: T) => void): () => void {
    return this.listeners.add(fn);
  }

  close(): void {
    this.flush();
    this.writing = 'closed';
    this.pending = null;
    this.cancelTimer();
    for (const end of this.ends) end();
  }

  private watches(key: string): boolean {
    if (key === this.schema.key) return true;
    if (this.stored?.key === this.schema.key && this.stored.text !== null)
      return false;
    return this.schema.legacy?.some((old) => old.key === key) ?? false;
  }

  /** A refused read must stop the search before any older legacy key. */
  private inspect(): { status: KvWrite; source: StoredSource } {
    let status: KvWrite = 'ok';
    const read = (key: string) =>
      this.kv.get(key, (reason) => {
        status = reason;
      });
    const source = { key: this.schema.key, text: read(this.schema.key) };
    if (source.text !== null) return { status, source };
    for (const { key } of this.schema.legacy ?? []) {
      if (status !== 'ok') break;
      const text = read(key);
      if (text !== null) return { status, source: { key, text } };
    }
    return { status, source };
  }

  private matches(text: string | null, key = this.schema.key): boolean {
    return this.stored?.key === key && this.stored.text === text;
  }

  private decode(source?: StoredSource): DecodedSave<T> {
    return decodeSave(this.schema, (key) =>
      source?.key === key ? source.text : null,
    );
  }

  private caughtUp(): KvWrite {
    this.pending = null;
    this.recovery = undefined;
    this.status = 'ok';
    return this.status;
  }

  private store(prior: KvWrite = 'ok', scheduleRetry = true): KvWrite {
    // A timer or pagehide can arrive before a peer's storage event.
    const requested = this.value;
    const read = prior === 'ok' ? this.refresh(true) : prior;
    if (this.writing !== 'open') return 'blocked';
    const text = encodeSave(this.schema, this.pending ? this.value : requested);
    if (read === 'ok' && this.matches(text)) return this.caughtUp();
    if (!this.pending) return 'blocked';
    if (this.pending === 'write') this.pending = 'reconcile';
    this.status = read === 'ok' ? this.kv.set(this.schema.key, text) : read;
    if (this.status === 'ok') {
      this.stored = { key: this.schema.key, text };
      this.caughtUp();
    } else if (!scheduleRetry) {
      // A persistent refusal must not poll storage every quiet period.
      return this.status;
    }
    this.cancelTimer();
    this.timer = setTimeout(() => this.quietEnded(), STORE_QUIET_MS);
    return this.status;
  }

  private cancelTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private quietEnded(): void {
    this.timer = null;
    this.flush();
  }

  private lifecycle(event: LifecycleEvent): void {
    if (event === 'hidden' || event === 'pagehide') this.flush();
    if (event === 'visible' || event === 'restored') this.refresh();
  }

  private refresh(storing = false): KvWrite {
    const { status, source } = this.inspect();
    if (status !== 'ok' || this.matches(source.text, source.key)) return status;
    const found = this.decode(source);
    if (this.blockedBy(found)) return 'blocked';
    if (this.pending === 'write') {
      this.stored = source;
      if (!storing) this.store();
      return 'ok';
    }
    if (found.from === 'fresh' && found.why !== 'empty') return 'blocked';
    this.changed(source, found);
    return 'ok';
  }

  private blockedBy(found: DecodedSave<T>): boolean {
    if (!isNewer(found)) return false;
    this.writing = 'newer';
    this.pending = null;
    this.recovery = undefined;
    return true;
  }

  /** Another tab changed the selected save. */
  private changed(source: StoredSource, found: DecodedSave<T>): void {
    const before = this.stored;
    this.stored = source;
    // The first successful empty read confirms the initial in-memory base.
    if (!before && found.from === 'fresh') return;
    this.value =
      this.recovery && found.from !== 'fresh'
        ? this.recovery(this.decode(before).value, this.value, found.value)
        : found.value;
    const upgrading = this.pending === 'upgrade' && needsUpgrade(found);
    if (!upgrading && this.value === found.value) this.caughtUp();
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
