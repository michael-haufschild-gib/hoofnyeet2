/**
 * The FramePort on requestAnimationFrame: the page's one display loop,
 * running only while something listens and the page can be seen.
 */

import type { FramePort, LifecyclePort, Scope } from '@kiln/core';
import { rethrowAll, withError } from './listeners.ts';

/** What the frame loop reads from the page. */
export type FramePage = Pick<
  Window,
  'requestAnimationFrame' | 'cancelAnimationFrame'
> & { readonly performance: Pick<Performance, 'now'> };

/** One display loop over `page`, paused by `life`. */
export class WebFrames implements FramePort {
  private listeners: readonly ((ms: number) => void)[] = [];
  private handle: number | null = null;
  private closed = false;
  private readonly page: FramePage;
  private readonly life: LifecyclePort;
  private readonly callback: (ms: number) => void;

  constructor(page: FramePage, life: LifecyclePort) {
    this.page = page;
    this.life = life;
    this.callback = (ms) => this.run(ms);
  }

  now(): number {
    return this.page.performance.now();
  }

  /** The viewport must publish a pending turn before an existing draw listener can paint. */
  onFrame(fn: (ms: number) => void, phase?: 'measure'): () => void {
    const entry = (ms: number): void => fn(ms);
    this.listeners =
      phase === 'measure'
        ? [entry, ...this.listeners]
        : [...this.listeners, entry];
    this.wake();
    return () => {
      this.listeners = this.listeners.filter((listener) => listener !== entry);
      if (this.listeners.length === 0) this.sleep();
    };
  }

  /** Requests the next frame, unless one is pending, nothing listens, the page is hidden or the loop is closed. */
  wake(): void {
    if (this.closed || this.handle !== null) return;
    if (this.listeners.length === 0) return;
    if (this.life.visibility === 'hidden') return;
    this.handle = this.page.requestAnimationFrame(this.callback);
  }

  /** Cancels the frame requested and requests none again. */
  close(): void {
    this.closed = true;
    this.sleep();
  }

  /** Cancels the frame requested, if any. */
  sleep(): void {
    if (this.handle === null) return;
    this.page.cancelAnimationFrame(this.handle);
    this.handle = null;
  }

  /**
   * One display frame stamped `ms`: the next frame is requested before any
   * listener runs, so one that throws stops no frames, and every listener
   * of the round runs before its error is rethrown.
   * @hot
   */
  private run(ms: number): void {
    this.handle = null;
    this.wake();
    const round = this.listeners;
    let errors: unknown[] | null = null;
    for (let index = 0; index < round.length; index += 1) {
      const listener = round[index];
      if (listener === undefined || !this.listeners.includes(listener))
        continue;
      try {
        listener(ms);
      } catch (error) {
        errors = withError(errors, error);
      }
    }
    rethrowAll(errors, 'frame listeners');
  }
}

/**
 * The page's frames until `scope` ends. Frames stop while `life` reads
 * the page as hidden (after visibilitychange or pagehide) and start again
 * when it is shown.
 */
export function webFrames(
  page: FramePage,
  life: LifecyclePort,
  scope: Scope,
): WebFrames {
  const frames = new WebFrames(page, life);
  scope.onDispose(
    life.on((event) => {
      if (event === 'hidden' || event === 'pagehide') frames.sleep();
      if (event === 'visible' || event === 'restored') frames.wake();
    }),
  );
  scope.onDispose(() => frames.close());
  return frames;
}
