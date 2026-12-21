/**
 * One entry's trip over the network: a place among the parallel requests,
 * attempts under a deadline, and retries after a pause. Never rejects: every
 * way it can end is a Fetched value.
 */

import type { CatalogEntry, Frame } from './catalog.ts';
import type { MediaPort } from './media.ts';
import { mediaUrl } from './media-url.ts';
import {
  foreground,
  type InterruptedLoad,
  sleeping,
  unlessAborted,
  wake,
} from './suspend.ts';

/**
 * How the loader treats the network (design §3.5): at most `parallel`
 * requests at once across every load, `timeoutMs` for each attempt (the
 * request, its body and the decode), and `retries` more attempts after a
 * failure, the n-th after `backoffMs[n - 1]`.
 */
export const LOAD_POLICY = Object.freeze({
  parallel: 6,
  timeoutMs: 15_000,
  retries: 2,
  backoffMs: Object.freeze([500, 1500]),
});

/**
 * Why an entry did not load: 'http' (a response that was not ok, its status
 * kept), 'network' (no response came), 'timeout' (an attempt outlived
 * LOAD_POLICY.timeoutMs) or 'decode' (the bytes are no picture or font the
 * page can read).
 */
export type FailReason = 'http' | 'network' | 'timeout' | 'decode';

/**
 * What one request is for: a catalog entry, or a picture or a sound known by
 * its public path alone (AssetLoader.loadFile).
 */
export type Wanted = (
  | CatalogEntry
  | { readonly kind: 'image'; readonly url: string }
  | { readonly kind: 'audio'; readonly url: string }
) & { crop?: Frame | null };

/** A file can share one decoded rectangle or a previously requested full page.
 * Encoded reservations leave this choice to the first real decoder. */
export function chooseCrop(entry: Wanted, crop?: Frame) {
  if ('bytes' in entry) return;
  const live = entry.crop;
  if (live === undefined) entry.crop = crop ? Object.freeze({ ...crop }) : null;
  else if (
    live &&
    (live.x !== crop?.x ||
      live.y !== crop.y ||
      live.w !== crop.w ||
      live.h !== crop.h)
  )
    throw new Error(
      `[AGENT FIX]: incompatible crops for ${entry.url}. Share one rectangle until release.`,
    );
}

/** The bytes and pixels kept across GPU uploads and render context loss. */
export type HeldBytes<K extends string> = {
  readonly id: K;
  readonly entry: Wanted;
  bytes: Uint8Array<ArrayBuffer> | null;
  bitmap: ImageBitmap | null;
  redecoding: Promise<ImageBitmap> | null;
  restoring?: AbortController;
};

/** Decodes the kept bytes of a closed picture again. */
export async function restoreBitmap(
  media: MediaPort,
  slot: HeldBytes<string>,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<ImageBitmap> {
  const life = media.lifecycle;
  slot.restoring = life && new AbortController();
  const hold = slot.restoring;
  try {
    while (life && hold && sleeping(life, hold.signal))
      await wake(life, hold.signal);
    hold?.signal.throwIfAborted();
    const bitmap = await picture(media, slot.entry, bytes, hold?.signal);
    while (life && hold && sleeping(life, hold.signal))
      await wake(life, hold.signal);
    if (slot.bytes === bytes) {
      slot.bitmap = bitmap;
      return bitmap;
    }
    bitmap.close();
    throw new Error(`${slot.id} was released while it was decoded again`);
  } finally {
    if (slot.bytes === bytes) {
      slot.redecoding = null;
      if (hold) delete slot.restoring;
    }
  }
}

/** A picture can wait for an owner that will actually draw it. */
export type ImageMode = 'bitmap' | 'encoded';

/** Priority among waiting requests. A transfer already underway keeps its place. */
export type LoadPriority = 'urgent' | 'normal' | 'prefetch';

type Demand = ReadonlySet<{ readonly priority: LoadPriority }>;

interface AttemptPlan {
  readonly waiters: Demand;
  readonly images: ImageMode;
  readonly bytes: Uint8Array<ArrayBuffer> | null;
}

/** How one entry's fetch ended. */
export type Fetched =
  | {
      readonly kind: 'ok';
      readonly bytes: Uint8Array<ArrayBuffer>;
      readonly bitmap: ImageBitmap | null;
    }
  | {
      readonly kind: 'failed';
      readonly reason: FailReason;
      readonly status: number;
      readonly attempts: number;
      readonly message: string;
    }
  | { readonly kind: 'aborted' };

const ABORTED: Fetched = Object.freeze({ kind: 'aborted' });

const ORDER = ['urgent', 'normal', 'prefetch'] as const;

/** The last urgent caller can leave before a shared transfer starts. */
function priorityOf(waiters: Demand) {
  let wanted: LoadPriority = 'prefetch';
  for (const { priority } of waiters) {
    if (priority === 'urgent') return priority;
    if (priority === 'normal') wanted = priority;
  }
  return wanted;
}

type Line = Map<AbortSignal, () => void>;

/** At most `limit` active requests, first come first served within each priority. */
export class Gate {
  private readonly limit: number;
  private active = 0;
  private readonly lines: Record<LoadPriority, Line> = {
    urgent: new Map(),
    normal: new Map(),
    prefetch: new Map(),
  };

  constructor(limit: number) {
    this.limit = limit;
  }

  /** A shared request takes the priority of its most urgent remaining caller. */
  refresh(signal: AbortSignal, waiters: Demand) {
    const target = this.lines[priorityOf(waiters)];
    if (target.has(signal)) return;
    for (const priority of ORDER) {
      const line = this.lines[priority];
      const start = line.get(signal);
      if (!start) continue;
      line.delete(signal);
      target.set(signal, start);
      return;
    }
  }

  /** Resolves 'entered' once a place is free, or 'aborted' if `signal` aborts first. */
  enter(signal: AbortSignal, waiters: Demand): Promise<'entered' | 'aborted'> {
    if (signal.aborted) return Promise.resolve('aborted');
    if (this.active < this.limit) {
      this.active++;
      return Promise.resolve('entered');
    }
    return new Promise((resolve) => {
      const drop = () => {
        for (const priority of ORDER) this.lines[priority].delete(signal);
        resolve('aborted');
      };
      signal.addEventListener('abort', drop, { once: true });
      this.lines[priorityOf(waiters)].set(signal, () => {
        signal.removeEventListener('abort', drop);
        this.active++;
        resolve('entered');
      });
    });
  }

  /** Frees a place for the oldest request in the first nonempty line. */
  leave(): void {
    this.active--;
    for (const priority of ORDER) {
      const line = this.lines[priority];
      const first = line.entries().next();
      if (first.done) continue;
      const [signal, start] = first.value;
      line.delete(signal);
      start();
      return;
    }
  }
}

/** The text of whatever was thrown. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function picture(
  media: MediaPort,
  entry: Wanted,
  bytes: Uint8Array<ArrayBuffer>,
  signal?: AbortSignal,
) {
  const decoding = media.decodeImage(bytes, entry.crop ?? undefined);
  return signal
    ? unlessAborted(decoding, signal, (late) => late.close())
    : decoding;
}

/** The bitmap of a picture, the registration of a font; nothing for a sound. */
async function decoded(
  media: MediaPort,
  entry: Wanted,
  bytes: Uint8Array<ArrayBuffer>,
  signal: AbortSignal,
  images: ImageMode,
): Promise<ImageBitmap | null> {
  if (
    entry.kind === 'audio' ||
    (entry.kind === 'image' && images === 'encoded')
  )
    return null;
  if (entry.kind === 'image') return picture(media, entry, bytes, signal);
  const face = media.addFont(entry.family, entry.weight, bytes, signal);
  await unlessAborted(face, signal, () => undefined);
  return null;
}

type Phase = 'network' | 'decode' | 'waiting';

/** A consumer which failed or shut down cannot use a fresh download either. */
function failedAttempt(
  error: unknown,
  signal: AbortSignal,
  attempts: number,
  phase: Phase,
  expired: boolean,
): Fetched {
  const reason = expired ? 'timeout' : phase;
  if (signal.aborted || reason === 'waiting') return ABORTED;
  return {
    kind: 'failed',
    reason,
    status: 0,
    attempts,
    message: messageOf(error),
  };
}

/** Only the first attempt can use reserved bytes. Reopening its interrupted
 * decode uses the same body without changing the retry count. */
function attempt(
  media: MediaPort,
  entry: Wanted,
  signal: AbortSignal,
  attempts: number,
  plan: AttemptPlan,
): Promise<Fetched> {
  const held = attempts === 1 ? plan.bytes : null;
  if (!media.lifecycle)
    return request(media, entry, signal, attempts, plan.images, held);
  return foreground(media.lifecycle, signal, (interval) =>
    request(
      media,
      entry,
      signal,
      attempts,
      plan.images,
      interval.bytes ?? held,
      interval,
    ),
  );
}

/** One uninterrupted request under the deadline. */
async function request(
  media: MediaPort,
  entry: Wanted,
  signal: AbortSignal,
  attempts: number,
  images: ImageMode,
  bytes: Uint8Array<ArrayBuffer> | null,
  interval?: InterruptedLoad,
): Promise<Fetched> {
  if (signal.aborted) return ABORTED;
  const work = new AbortController();
  const stop = () => work.abort(signal.reason);
  signal.addEventListener('abort', stop, { once: true });
  const off = interval?.observe(work);
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    work.abort();
  }, LOAD_POLICY.timeoutMs);
  const beforeBitmap =
    entry.kind === 'image' && images === 'bitmap'
      ? media.beforeBitmap
      : undefined;
  let phase: Phase = 'waiting';
  try {
    // Reserve the loader slot but leave the network idle during an outage.
    const ready = beforeBitmap?.();
    if (ready) {
      await unlessAborted(ready, work.signal, () => undefined);
      work.signal.throwIfAborted();
    }
    interval?.checkpoint(work.signal);
    phase = 'network';
    if (!bytes) {
      const response = await media.fetch(mediaUrl(entry.url), work.signal);
      interval?.checkpoint(work.signal);
      if (!response.ok) {
        const message = `HTTP ${response.status}`;
        return {
          kind: 'failed',
          reason: 'http',
          status: response.status,
          attempts,
          message,
        };
      }
      bytes = new Uint8Array(await response.arrayBuffer());
      interval?.checkpoint(work.signal, bytes);
    }
    // The consumer can disappear during a download. Keep these bytes
    // compressed. Recovery uses redecode(), directly on the decoder.
    phase = 'waiting';
    const waiting = beforeBitmap?.();
    if (waiting) {
      await unlessAborted(waiting, work.signal, () => undefined);
      work.signal.throwIfAborted();
    }
    interval?.checkpoint(work.signal);
    phase = 'decode';
    const bitmap = await decoded(media, entry, bytes, work.signal, images);
    return { kind: 'ok', bytes, bitmap };
  } catch (error) {
    return failedAttempt(error, signal, attempts, phase, expired);
  } finally {
    off?.();
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    work.abort();
  }
}

/** Resolves 'done' after `ms`, or 'aborted' as soon as `signal` aborts. */
function pause(ms: number, signal: AbortSignal): Promise<'done' | 'aborted'> {
  return new Promise((resolve) => {
    const stop = () => {
      clearTimeout(timer);
      resolve('aborted');
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve('done');
    }, ms);
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  });
}

/**
 * Fetches and decodes `entry` under LOAD_POLICY, each attempt holding a place
 * of `gate`. Ends 'aborted' as soon as `signal` aborts, waiting, pausing or
 * mid-attempt.
 */
export async function fetchEntry(
  media: MediaPort,
  gate: Gate,
  entry: Wanted,
  signal: AbortSignal,
  plan: AttemptPlan,
): Promise<Fetched> {
  let last: Fetched = ABORTED;
  for (let n = 1; n <= LOAD_POLICY.retries + 1; n += 1) {
    const wait = LOAD_POLICY.backoffMs[n - 2] ?? 0;
    if (n > 1 && (await pause(wait, signal)) === 'aborted') return ABORTED;
    if ((await gate.enter(signal, plan.waiters)) === 'aborted') return ABORTED;
    try {
      last = await attempt(media, entry, signal, n, plan);
    } finally {
      gate.leave();
    }
    if (last.kind !== 'failed') return last;
  }
  return last;
}
