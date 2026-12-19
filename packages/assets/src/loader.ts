/**
 * The asset loader: the only code that fetches media. It loads a catalog's
 * groups, and public files no catalog lists, for owners, shares every entry
 * between the owners that load it, and frees an entry once its last owner
 * releases it.
 */

import type { Catalog } from './catalog.ts';
import {
  type FailReason,
  type Fetched,
  fetchEntry,
  Gate,
  LOAD_POLICY,
  type Wanted,
} from './fetch-entry.ts';
import type { MediaPort } from './media.ts';
import { mediaUrl } from './media-url.ts';

/** One entry of a group that did not load, after every attempt. */
export interface LoadFailure<Id extends string = string> {
  readonly id: Id;
  /** The URL requested: the entry's public path at its build version. */
  readonly url: string;
  readonly reason: FailReason;
  /** The HTTP status of the last attempt; 0 when no response came. */
  readonly status: number;
  /** Attempts made: 1 + LOAD_POLICY.retries for a failure. */
  readonly attempts: number;
  /** The last attempt's error, for logs; not worded for players. */
  readonly message: string;
}

/**
 * How a load went: 'loaded' (the owner holds every entry of the group),
 * 'failed' (some entries failed; the rest are held), 'aborted' (the signal
 * or release() stopped it first; entries that loaded before are held) or
 * 'unknown-group' (the catalog has no such group).
 */
export type LoadOutcome = 'loaded' | 'failed' | 'aborted' | 'unknown-group';

/**
 * A public file's path, such as `/art/sprites/hay.webp`: what
 * AssetLoader.loadFile loads, and the id and group it is read by.
 */
export type MediaPath = `/${string}`;

/** What one load() came to. It never rejects: failures are values here. */
export interface LoadReport<
  Id extends string = string,
  Group extends string = string,
> {
  readonly group: Group;
  readonly outcome: LoadOutcome;
  /** The group's entries the owner holds now, in group order. */
  readonly loaded: readonly Id[];
  readonly failed: readonly LoadFailure<Id>[];
  /** The group's entries the abort left unloaded, in group order. */
  readonly aborted: readonly Id[];
}

/** Who a load is for and what may stop it. */
export interface LoadOptions {
  /** The holder of what loads (a scope, a level); release(owner) frees it. */
  readonly owner: object;
  /** Aborting it ends the load at once and cancels requests no other load waits for. */
  readonly signal: AbortSignal;
  /**
   * Called as each entry settles: `settled` of `of` entries, failures
   * counted. Each call runs in a microtask of its own, as an event listener
   * does: a throw from it is reported as uncaught and the load goes on.
   */
  readonly progress?: (settled: number, of: number) => void;
}

/** How one entry ended for one load; report() puts the id on a failure. */
type Settle =
  | { readonly kind: 'held' }
  | { readonly kind: 'failed'; readonly failure: Omit<LoadFailure, 'id'> }
  | { readonly kind: 'aborted' };

const HELD = Object.freeze({ kind: 'held' });
const ABORTED = Object.freeze({ kind: 'aborted' });

/** One load() while it runs. */
interface Call {
  readonly owner: object;
  /** Aborted by the load's signal or by release(owner). */
  readonly cancel: AbortController;
}

/** One entry's fetch, shared by every load waiting for it. */
interface Flight {
  readonly controller: AbortController;
  readonly waiters: Set<Call>;
  readonly done: Promise<Settle>;
}

/** What the loader has of one entry. */
type SlotState =
  | { readonly kind: 'empty' }
  | { readonly kind: 'loading'; readonly flight: Flight }
  | { readonly kind: 'held' };

/** One catalog entry or file, by its id or path, and what is loaded of it. */
interface Slot<K extends string> {
  readonly id: K;
  readonly entry: Wanted;
  readonly owners: Set<object>;
  state: SlotState;
  bytes: Uint8Array<ArrayBuffer> | null;
  bitmap: ImageBitmap | null;
  redecoding: Promise<ImageBitmap> | null;
}

const EMPTY = Object.freeze({ kind: 'empty' });

/** A slot of `entry` with nothing loaded yet. */
function emptySlot<K extends string>(id: K, entry: Wanted): Slot<K> {
  return {
    id,
    entry,
    owners: new Set(),
    state: EMPTY,
    bytes: null,
    bitmap: null,
    redecoding: null,
  };
}

/** True for a bitmap still open: close() leaves an ImageBitmap 0 by 0. */
function isOpen(bitmap: ImageBitmap | null): bitmap is ImageBitmap {
  return bitmap !== null && bitmap.width > 0;
}

/**
 * Loads a catalog's groups, and files by their public path, through a
 * MediaPort (webMedia() on the page) and keeps what it loads: a picture's
 * encoded bytes and its bitmap, a sound's encoded bytes, a font registered
 * for the page's life. Requests follow LOAD_POLICY and are shared: an entry
 * two loads want is fetched once.
 */
export class AssetLoader<
  Id extends string = string,
  Group extends string = string,
> {
  private readonly catalog: Catalog<Id, Group>;
  private readonly media: MediaPort;
  private readonly gate = new Gate(LOAD_POLICY.parallel);
  private readonly slots = new Map<Id | MediaPath, Slot<Id | MediaPath>>();
  private readonly calls = new Set<Call>();

  /**
   * A loader of `catalog` (a game's, from @kiln/assets#defineCatalog).
   * Throws an [AGENT FIX] Error for a group naming an id without an entry.
   */
  constructor(catalog: Catalog<Id, Group>, media: MediaPort) {
    this.catalog = catalog;
    this.media = media;
    for (const [group, ids] of Object.entries<readonly Id[]>(catalog.groups))
      for (const id of ids) this.slots.set(id, this.slotFor(group, id));
  }

  /**
   * Loads every entry of `group` for `o.owner` and resolves with a report;
   * never rejects. Entries held already count at once; failed ones are not
   * kept, so a later load tries them again.
   */
  async load(group: Group, o: LoadOptions): Promise<LoadReport<Id, Group>> {
    if (!Object.hasOwn(this.catalog.groups, group))
      return report(group, 'unknown-group', [], []);
    return this.loadIds(group, this.catalog.groups[group], o);
  }

  /**
   * Loads the public file at `url`, a picture or a sound the catalog does
   * not list, for `o.owner`, as load() loads a group of one: one request
   * however many loads want it, under LOAD_POLICY, never rejecting. The url
   * is its id and its group: bitmap, encoded, redecode and release read it
   * as they read a catalog entry. Throws an [AGENT FIX] Error when `url` is
   * already the id of an entry of another kind or url.
   */
  loadFile(
    url: MediaPath,
    kind: 'image' | 'audio',
    o: LoadOptions,
  ): Promise<LoadReport<MediaPath, MediaPath>> {
    const known = this.slots.get(url);
    const entry: Wanted =
      kind === 'image' ? { kind: 'image', url } : { kind: 'audio', url };
    if (known === undefined) this.slots.set(url, emptySlot(url, entry));
    else if (known.entry.kind !== kind || known.entry.url !== url)
      throw new Error(
        `[AGENT FIX]: loadFile(${url}, '${kind}') names the ${known.entry.kind} entry ${url} of ${known.entry.url}; load that entry as it was declared, or give the file its own path.`,
      );
    return this.loadIds(url, [url], o);
  }

  /** The decoded picture `id`, or null when it is not held or its bitmap was closed (see redecode). */
  bitmap(id: Id | MediaPath): ImageBitmap | null {
    const bitmap = this.slots.get(id)?.bitmap ?? null;
    return isOpen(bitmap) ? bitmap : null;
  }

  /**
   * The encoded bytes of picture or sound `id` while it is held; null for a
   * font. Never hand their buffer to decodeAudioData, which detaches it:
   * pass @kiln/assets#decodableCopy of them.
   */
  encoded(id: Id | MediaPath): Uint8Array<ArrayBuffer> | null {
    return this.slots.get(id)?.bytes ?? null;
  }

  /**
   * The bitmap of picture `id` again, decoded from its kept bytes when the
   * held one was closed (the render host closes them after upload on phones
   * and redecodes to restore a lost context). Concurrent calls share one
   * decode. Rejects with an [AGENT FIX] Error for a picture not held.
   */
  redecode(id: Id | MediaPath): Promise<ImageBitmap> {
    const slot = this.slots.get(id);
    if (
      slot === undefined ||
      slot.entry.kind !== 'image' ||
      slot.bytes === null
    )
      return Promise.reject(
        new Error(
          `[AGENT FIX]: redecode(${id}) needs the kept bytes of a loaded picture. Load a group that holds ${id} and keep its owner until the restore is done.`,
        ),
      );
    if (isOpen(slot.bitmap)) return Promise.resolve(slot.bitmap);
    slot.redecoding ??= this.decodeAgain(slot, slot.bytes);
    return slot.redecoding;
  }

  /**
   * Ends `owner`'s claims: its running loads resolve 'aborted' (requests no
   * other load waits for are cancelled), and every entry no owner holds any
   * more is freed, bitmaps closed. Fonts stay registered.
   */
  release(owner: object): void {
    for (const call of this.calls)
      if (call.owner === owner) call.cancel.abort();
    for (const slot of this.slots.values()) {
      slot.owners.delete(owner);
      if (
        slot.owners.size === 0 &&
        slot.state.kind === 'held' &&
        slot.entry.kind !== 'font'
      )
        this.free(slot);
    }
  }

  /** Bytes held in memory: encoded bytes, and 4 per pixel of every open bitmap. */
  get cpuBytes(): number {
    return this.cpuBytesOf('all');
  }

  /** Distinguish picture copies from retained tracks when both share the request pool. */
  cpuBytesOf(kind: Wanted['kind'] | 'all'): number {
    let total = 0;
    for (const { entry, bytes, bitmap } of this.slots.values()) {
      if (kind !== 'all' && kind !== entry.kind) continue;
      total += bytes?.byteLength ?? 0;
      if (isOpen(bitmap)) total += 4 * bitmap.width * bitmap.height;
    }
    return total;
  }

  /** Loads `ids` (slots the loader has) for `o.owner` as the group `group`. */
  private async loadIds<K extends Id | MediaPath, G extends string>(
    group: G,
    ids: readonly K[],
    o: LoadOptions,
  ): Promise<LoadReport<K, G>> {
    if (o.signal.aborted)
      return report(
        group,
        'aborted',
        ids,
        ids.map(() => ABORTED),
      );
    const call: Call = { owner: o.owner, cancel: new AbortController() };
    const forward = () => call.cancel.abort();
    o.signal.addEventListener('abort', forward, { once: true });
    this.calls.add(call);
    let settled = 0;
    const count = (outcome: Settle) => {
      if (outcome.kind === 'aborted') return outcome;
      settled += 1;
      notify(o.progress, settled, ids.length);
      return outcome;
    };
    try {
      const outcomes = await Promise.all(
        ids.map((id) => this.want(this.slot(id), call).then(count)),
      );
      return report(group, outcomeOf(outcomes), ids, outcomes);
    } finally {
      o.signal.removeEventListener('abort', forward);
      this.calls.delete(call);
    }
  }

  /** A fresh slot for `id` of `group`, or the [AGENT FIX] when the catalog has no entry for it. */
  private slotFor(group: string, id: Id): Slot<Id | MediaPath> {
    const known = this.slots.get(id);
    if (known !== undefined) return known;
    if (!Object.hasOwn(this.catalog.entries, id))
      throw new Error(
        `[AGENT FIX]: catalog group ${group} names ${id}, which has no entry. Build the catalog with defineCatalog from the generated assets.gen.json.`,
      );
    return emptySlot(id, this.catalog.entries[id]);
  }

  /** The slot of an id of a group or a file; the constructor or loadFile made it. */
  private slot(id: Id | MediaPath): Slot<Id | MediaPath> {
    const slot = this.slots.get(id);
    if (slot === undefined) throw new Error(`${id} is in no catalog group`);
    return slot;
  }

  /** How `slot` ends for `call`: held at once, or when the shared fetch settles. */
  private want(slot: Slot<Id | MediaPath>, call: Call): Promise<Settle> {
    if (slot.state.kind === 'held') {
      slot.owners.add(call.owner);
      return Promise.resolve(HELD);
    }
    const flight =
      slot.state.kind === 'loading' ? slot.state.flight : this.start(slot);
    return new Promise((resolve) => {
      const signal = call.cancel.signal;
      const leave = () => {
        flight.waiters.delete(call);
        if (flight.waiters.size === 0) this.abandon(slot, flight);
        resolve(ABORTED);
      };
      if (signal.aborted) {
        leave();
        return;
      }
      flight.waiters.add(call);
      signal.addEventListener('abort', leave, { once: true });
      void flight.done.then((outcome) => {
        signal.removeEventListener('abort', leave);
        resolve(outcome);
      });
    });
  }

  /** Starts the shared fetch of `slot`. */
  private start(slot: Slot<Id | MediaPath>): Flight {
    const controller = new AbortController();
    const fetched = fetchEntry(
      this.media,
      this.gate,
      slot.entry,
      controller.signal,
    );
    const flight: Flight = {
      controller,
      waiters: new Set(),
      done: fetched.then((result) => this.settle(slot, flight, result)),
    };
    slot.state = { kind: 'loading', flight };
    return flight;
  }

  /**
   * Cancels a fetch no load waits for any more. The slot empties at once, not
   * when the cancel settles, so a load that comes in between starts a fetch
   * of its own rather than joining the cancelled one.
   */
  private abandon(slot: Slot<Id | MediaPath>, flight: Flight): void {
    if (slot.state.kind === 'loading' && slot.state.flight === flight)
      slot.state = EMPTY;
    flight.controller.abort();
  }

  /** Keeps a fetch's result for the loads still waiting, or drops it when none is. */
  private settle(
    slot: Slot<Id | MediaPath>,
    flight: Flight,
    result: Fetched,
  ): Settle {
    const current =
      slot.state.kind === 'loading' && slot.state.flight === flight;
    if (result.kind === 'ok' && current && flight.waiters.size > 0) {
      slot.bytes = slot.entry.kind === 'font' ? null : result.bytes;
      slot.bitmap = result.bitmap;
      slot.state = HELD;
      for (const call of flight.waiters) slot.owners.add(call.owner);
      return HELD;
    }
    if (result.kind === 'ok') result.bitmap?.close();
    if (current) slot.state = EMPTY;
    if (result.kind !== 'failed') return ABORTED;
    const { reason, status, attempts, message } = result;
    const url = mediaUrl(slot.entry.url);
    return {
      kind: 'failed',
      failure: { url, reason, status, attempts, message },
    };
  }

  /** Decodes the kept bytes of a closed picture again. */
  private async decodeAgain(
    slot: Slot<Id | MediaPath>,
    bytes: Uint8Array<ArrayBuffer>,
  ): Promise<ImageBitmap> {
    try {
      const bitmap = await this.media.decodeImage(bytes);
      if (slot.bytes === bytes) {
        slot.bitmap = bitmap;
        return bitmap;
      }
      bitmap.close();
      throw new Error(`${slot.id} was released while it was decoded again`);
    } finally {
      slot.redecoding = null;
    }
  }

  /** Drops everything held of `slot`. */
  private free(slot: Slot<Id | MediaPath>): void {
    slot.bitmap?.close();
    slot.bitmap = null;
    slot.bytes = null;
    slot.state = EMPTY;
  }
}

/**
 * Hands `settled` of `of` to `progress` in a microtask of its own, so a
 * throw from it is reported as uncaught, never a rejection of load().
 */
function notify(
  progress: LoadOptions['progress'],
  settled: number,
  of: number,
): void {
  if (progress !== undefined) queueMicrotask(() => progress(settled, of));
}

/** 'aborted' when any entry was cut short, else 'failed' when any failed, else 'loaded'. */
function outcomeOf(outcomes: readonly Settle[]): LoadOutcome {
  if (outcomes.some((outcome) => outcome.kind === 'aborted')) return 'aborted';
  if (outcomes.some((outcome) => outcome.kind === 'failed')) return 'failed';
  return 'loaded';
}

/** The report of a load of `ids` that ended in `outcomes`, one per id. */
function report<Id extends string, Group extends string>(
  group: Group,
  outcome: LoadOutcome,
  ids: readonly Id[],
  outcomes: readonly Settle[],
): LoadReport<Id, Group> {
  const kindOf = (index: number) => outcomes[index]?.kind;
  return Object.freeze({
    group,
    outcome,
    loaded: ids.filter((_, index) => kindOf(index) === 'held'),
    failed: ids.flatMap((id, index) => {
      const settle = outcomes[index];
      return settle?.kind === 'failed' ? [{ id, ...settle.failure }] : [];
    }),
    aborted: ids.filter((_, index) => kindOf(index) === 'aborted'),
  });
}
