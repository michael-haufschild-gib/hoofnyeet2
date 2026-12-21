import type { LifecyclePort } from '@kiln/core';

/**
 * `work`'s value, or a rejection with the abort reason once `signal`
 * aborts first; a value that comes after that goes to `discard`, so a late
 * bitmap is closed rather than leaked.
 */
export function unlessAborted<T>(
  work: Promise<T>,
  signal: AbortSignal,
  discard: (late: T) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener('abort', stop);
        if (signal.aborted) discard(value);
        else resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', stop);
        reject(error);
      },
    );
  });
}

/** A complete body stays with this attempt if only its decode was interrupted. */
export type InterruptedLoad = {
  interrupted: boolean;
  bytes: Uint8Array<ArrayBuffer> | null;
  observe(work: AbortController): () => void;
  /** Keep a completed body even if a pause won the race to the next stage. */
  checkpoint(signal: AbortSignal, bytes?: Uint8Array<ArrayBuffer>): void;
};

/** Owners can go away without a resume event. */
export function sleeping(life: LifecyclePort, signal: AbortSignal) {
  return life.visibility === 'hidden' && !signal.aborted;
}

/** The caller rechecks visibility in case a second pause beats the microtask. */
export function wake(life: LifecyclePort, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    function finish() {
      off();
      signal.removeEventListener('abort', finish);
      resolve();
    }
    const off = life.on(() => {
      if (life.visibility === 'visible') finish();
    });
    signal.addEventListener('abort', finish, { once: true });
  });
}

function interruptedLoad(life: LifecyclePort): InterruptedLoad {
  return {
    interrupted: false,
    bytes: null,
    checkpoint(signal, bytes) {
      if (bytes) this.bytes = bytes;
      signal.throwIfAborted();
    },
    observe(work) {
      return life.on(() => {
        if (sleeping(life, work.signal)) {
          this.interrupted = true;
          work.abort();
        }
      });
    },
  };
}

/**
 * The owner keeps the queue slot. Only the attempt's private work is
 * cancelled. Its late bitmap goes through the normal abort cleanup.
 */
export async function foreground<T extends { readonly kind: string }>(
  life: LifecyclePort,
  signal: AbortSignal,
  run: (interval: InterruptedLoad) => Promise<T>,
): Promise<T | { kind: 'aborted' }> {
  const interval = interruptedLoad(life);
  for (;;) {
    while (sleeping(life, signal)) await wake(life, signal);
    if (signal.aborted) return { kind: 'aborted' };
    interval.interrupted = false;
    const result = await run(interval);
    if (interval.interrupted && result.kind !== 'ok') continue;
    // A completed decode may have won the cancellation race.
    while (sleeping(life, signal)) await wake(life, signal);
    return result;
  }
}
