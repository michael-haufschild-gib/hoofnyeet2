/**
 * The asset loader: the only code that fetches media. It loads a catalog's
 * groups, and public files no catalog lists, for owners, shares every entry
 * between the owners that load it, and frees an entry once its last owner
 * releases it.
 */

import type { Catalog, Frame } from './catalog.ts';
import {
  type ImageMode,
  type LoadPriority,
  type Fetched,
  chooseCrop,
  type HeldBytes,
  restoreBitmap,
  fetchEntry,
  Gate,
  LOAD_POLICY,
  type Wanted,
} from './fetch-entry.ts';
import type { MediaPort } from './media.ts';
import {
  type LoadReport,
  type Settle,
  outcomeOf,
  report,
} from './load-report.ts';
import { mediaUrl } from './media-url.ts';

/**
 * A public file's path, such as `/art/sprites/hay.webp`: what
 * AssetLoader.loadFile loads, and the id and group it is read by.
 */
export type MediaPath = `/${string}`;

type RequestedImage = ImageMode | 'open';

/** Who a load is for and what may stop it. */
export interface LoadOptions {
  /** The holder of what loads (a scope, a level); release(owner) frees it. */
  readonly owner: object;
  /** A higher priority takes the next slot ahead of queued work. Defaults to 'normal'. */
  readonly priority?: LoadPriority;
  /** 'encoded' reserves bytes. Default 'bitmap' accepts a previously uploaded image.
   * Use 'open' to create a new texture after another display closed its bitmap. */
  readonly images?: RequestedImage;
  /** Aborting it ends the load at once and cancels requests no other load waits for. */
  readonly signal: AbortSignal;
  /**
   * Called as each entry settles: `settled` of `of` entries, failures
   * counted. Each call runs in a microtask of its own, as an event listener
   * does: a throw from it is reported as uncaught and the load goes on.
   */
  readonly progress?: (settled: number, of: number) => void;
}

const HELD = Object.freeze({ kind: 'held' });
const ABORTED = Object.freeze({ kind: 'aborted' });

/** One load() while it runs. */
interface Call {
  readonly priority: LoadPriority;
  readonly images: RequestedImage;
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
interface Slot<K extends string> extends HeldBytes<K> {
  readonly owners: Set<object>;
  state: SlotState;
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

// A normal group can be resident on a phone after its bitmap was closed.
// A new texture, such as the run after a rehearsal, needs the pixels again.
function available(slot: Slot<string>, images: RequestedImage) {
  if (slot.entry.kind !== 'image' || images === 'encoded') return true;
  return images === 'open' ? isOpen(slot.bitmap) : slot.bitmap !== null;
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
   * already the id of an entry of another kind or url. A crop accepts a
   * shared full page. Incompatible crops throw until the file is released.
   */
  loadFile(
    url: MediaPath,
    kind: 'image' | 'audio',
    o: LoadOptions & { readonly crop?: Frame },
  ): Promise<LoadReport<MediaPath, MediaPath>> {
    const known = this.slots.get(url);
    const entry: Wanted =
      kind === 'image' ? { kind: 'image', url } : { kind: 'audio', url };
    if (known === undefined) this.slots.set(url, emptySlot(url, entry));
    else if (known.entry.kind !== kind || known.entry.url !== url)
      throw new Error(
        `[AGENT FIX]: loadFile(${url}, '${kind}') names the ${known.entry.kind} entry ${url} of ${known.entry.url}; load that entry as it was declared, or give the file its own path.`,
      );
    if (kind === 'image' && o.images !== 'encoded' && !o.signal.aborted)
      chooseCrop(known?.entry ?? entry, o.crop);
    return this.loadIds(url, [url], o);
  }

  /** Actual rectangle of a loaded file, retained through restore. Undefined for the full page. */
  crop(id: MediaPath): Frame | undefined {
    const slot = this.slots.get(id);
    return slot?.bitmap ? (slot.entry.crop ?? undefined) : undefined;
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
      slot.bitmap === null ||
      slot.bytes === null
    )
      return Promise.reject(
        new Error(
          `[AGENT FIX]: redecode(${id}) needs the kept bytes of a loaded picture. Load the bitmap of ${id} and keep its owner until the restore is done.`,
        ),
      );
    if (isOpen(slot.bitmap)) return Promise.resolve(slot.bitmap);
    slot.redecoding ??= restoreBitmap(this.media, slot, slot.bytes);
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
    const call: Call = {
      owner: o.owner,
      cancel: new AbortController(),
      images: o.images ?? 'bitmap',
      priority: o.priority ?? 'normal',
    };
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
    if (slot.state.kind === 'held' && available(slot, call.images)) {
      slot.owners.add(call.owner);
      return Promise.resolve(HELD);
    }
    const flight = this.join(slot, call);
    return new Promise((resolve) => {
      const signal = call.cancel.signal;
      const leave = () => {
        flight.waiters.delete(call);
        if (flight.waiters.size === 0) this.abandon(slot, flight);
        else this.gate.refresh(flight.controller.signal, flight.waiters);
        resolve(ABORTED);
      };
      if (signal.aborted) {
        leave();
        return;
      }
      signal.addEventListener('abort', leave, { once: true });
      void flight.done.then((outcome) => {
        signal.removeEventListener('abort', leave);
        resolve(outcome);
      });
    });
  }

  private join(slot: Slot<Id | MediaPath>, call: Call) {
    if (slot.state.kind !== 'loading') return this.start(slot, call);
    const { flight } = slot.state;
    flight.waiters.add(call);
    this.gate.refresh(flight.controller.signal, flight.waiters);
    return flight;
  }

  /** Starts the shared fetch of `slot`. */
  private start(slot: Slot<Id | MediaPath>, call: Call): Flight {
    const waiters = new Set([call]);
    const images = call.images === 'encoded' ? 'encoded' : 'bitmap';
    const controller = new AbortController();
    const fetched = fetchEntry(
      this.media,
      this.gate,
      slot.entry,
      controller.signal,
      { bytes: slot.bytes, images, waiters },
    );
    const flight: Flight = {
      controller,
      waiters,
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
      this.reset(slot);
    flight.controller.abort();
  }

  /** A reservation may still belong to a different owner if the bitmap load failed. */
  private reset(slot: Slot<Id | MediaPath>) {
    if (!slot.bitmap && slot.entry.crop !== undefined) delete slot.entry.crop;
    if (slot.owners.size) slot.state = HELD;
    else this.free(slot);
  }

  /** Keeps a fetch's result for the loads still waiting, or drops it when none is. */
  private settle(
    slot: Slot<Id | MediaPath>,
    flight: Flight,
    result: Fetched,
  ): Settle | Promise<Settle> {
    const current =
      slot.state.kind === 'loading' && slot.state.flight === flight;
    if (result.kind === 'ok' && current && flight.waiters.size > 0) {
      return this.hold(slot, flight, result);
    }
    if (result.kind === 'ok') result.bitmap?.close();
    if (current) this.reset(slot);
    if (result.kind !== 'failed') return ABORTED;
    const { reason, status, attempts, message } = result;
    const url = mediaUrl(slot.entry.url);
    return {
      kind: 'failed',
      failure: { url, reason, status, attempts, message },
    };
  }

  private hold(
    slot: Slot<Id | MediaPath>,
    flight: Flight,
    result: Extract<Fetched, { kind: 'ok' }>,
  ): Settle | Promise<Settle> {
    // Play joined a reservation while it was still downloading.
    if (slot.entry.kind === 'image' && !result.bitmap && needsBitmap(flight)) {
      return fetchEntry(
        this.media,
        this.gate,
        slot.entry,
        flight.controller.signal,
        {
          bytes: result.bytes,
          waiters: flight.waiters,
          images: 'bitmap',
        },
      ).then((ready) => this.settle(slot, flight, ready));
    }
    slot.bytes = slot.entry.kind === 'font' ? null : result.bytes;
    slot.bitmap = result.bitmap;
    if (!slot.bitmap && slot.entry.crop !== undefined) delete slot.entry.crop;
    slot.state = HELD;
    for (const call of flight.waiters) slot.owners.add(call.owner);
    return HELD;
  }

  /** Drops everything held of `slot`. */
  private free(slot: Slot<Id | MediaPath>): void {
    if (slot.restoring) {
      slot.restoring.abort();
      delete slot.restoring;
    }
    slot.bitmap?.close();
    slot.bitmap = null;
    slot.bytes = null;
    slot.redecoding = null;
    if (slot.entry.crop !== undefined) delete slot.entry.crop;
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

function needsBitmap(flight: Flight) {
  for (const call of flight.waiters) if (call.images !== 'encoded') return true;
  return false;
}
