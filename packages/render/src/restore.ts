/**
 * The render host's life through context losses: lost, then restored one
 * macrotask after the browser's webglcontextrestored (Pixi restores its own
 * systems first), recreated on a fresh canvas when a restore fails, and
 * failed after RESTORE_POLICY.failures failures in RESTORE_POLICY.windowS.
 */

import type { LifecyclePort } from '@kiln/core';

/** The limits of a restore, in seconds and counts. */
export const RESTORE_POLICY = Object.freeze({
  /**
   * Visible seconds to draw again after loss or when recreating.
   * A restore or recreate still unfinished then counts as a failure.
   */
  deadlineS: 3,
  /**
   * Failures (a restore or recreate that throws, outruns the deadline or
   * leaves a shader program unlinked) within windowS that end in 'failed'.
   */
  failures: 2,
  /** The window failures are counted in, seconds. */
  windowS: 60,
});

/**
 * What RenderHost.on reports: 'lost' (stop drawing; the run pauses),
 * 'restored' (the same canvas and renderer draw again), 'recreated' (a new
 * canvas and renderer replaced them: drop every reference to the old ones),
 * 'failed' (the GPU is gone for this page: persist the run and say so).
 */
export type RenderEvent = 'lost' | 'restored' | 'recreated' | 'failed';

/** RenderHost.on's listeners, by event. */
export class Listeners {
  private waiters: (() => void)[] = [];

  /** Request a frame for font readiness, even while the game is resting. */
  nextFrame(): Promise<void> {
    return new Promise((resolve) => {
      this.waiters.push(resolve);
      this.emit('work');
    });
  }

  /** Release waiters after one presentation or on disposal. */
  endFrame(): void {
    if (!this.waiters.length) return;
    const ready = this.waiters;
    this.waiters = [];
    for (const resolve of ready) resolve();
  }

  private readonly byEvent = new Map<RenderEvent | 'work', Set<() => void>>();

  /** Calls `fn` on every `event` until the returned function is called. */
  on(event: RenderEvent | 'work', fn: () => void): () => void {
    const set = this.byEvent.get(event) ?? new Set();
    this.byEvent.set(event, set);
    const listener = () => fn();
    set.add(listener);
    return () => set.delete(listener);
  }

  /** Tells every listener of `event`; a listener's throw is reported uncaught and costs no other its call. */
  emit(event: RenderEvent | 'work'): void {
    const listeners = this.byEvent.get(event);
    if (!listeners?.size) return;
    for (const listener of Array.from(listeners))
      try {
        listener();
      } catch (error) {
        queueMicrotask(() => {
          throw error;
        });
      }
  }

  /** Forgets every listener. */
  clear(): void {
    this.byEvent.clear();
  }
}

/** Where the renderer is: it draws only while 'ready'. */
export type GpuState =
  | 'ready'
  | 'lost'
  | 'restoring'
  | 'recreating'
  | 'failed'
  | 'disposed';

/** What the host does at each step of a recovery. */
export interface LifeSteps {
  /** While hidden, keep the time remaining and defer new GPU work. */
  readonly lifecycle?: LifecyclePort;
  /** The host's clock, seconds. */
  now(): number;
  /**
   * Restores every owner, texture and target on the current renderer.
   * `alive` turns false once a newer loss, a failure or dispose made this
   * recovery stale: stop early then.
   */
  restore(alive: () => boolean): Promise<void>;
  /** Retires the renderer and its canvas, then makes and restores fresh ones. */
  recreate(alive: () => boolean): Promise<void>;
  /** Tells the host's listeners. */
  emit(event: RenderEvent): void;
}

/** One caller of whenReady. */
interface Waiter {
  readonly resolve: () => void;
  readonly reject: (error: Error) => void;
}

/** Text for a failure, from whatever was thrown. */
function describe(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/**
 * The loss, restore and recreate state machine. Every recovery runs under a
 * generation: a loss in the middle of one starts the next, and the results
 * of the stale one are ignored.
 */
export class Lifeline {
  private current: GpuState = 'ready';
  private generation = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private remainingMs = RESTORE_POLICY.deadlineS * 1000;
  private startedMs = 0;
  private unwatch?: () => void;
  private queued: 'restore' | 'recreate' | null = null;
  private task: ReturnType<typeof setTimeout> | null = null;
  private failures: number[] = [];
  private waiters: Waiter[] = [];
  private why: string | null = null;
  private readonly steps: LifeSteps;

  constructor(steps: LifeSteps) {
    this.steps = steps;
  }

  /** The state now. */
  get state(): GpuState {
    return this.current;
  }

  /** Why the latest recovery failed, for logs; null until one has. */
  get failure(): string | null {
    return this.why;
  }

  /** Resolves once the renderer draws; rejects once it failed or was disposed. */
  whenReady(): Promise<void> {
    if (this.current === 'ready') return Promise.resolve();
    if (this.current === 'failed' || this.current === 'disposed')
      return Promise.reject(this.ended());
    return new Promise((resolve, reject) => {
      this.waiters.push({ resolve, reject });
    });
  }

  /** The canvas fired webglcontextlost. */
  lost(): void {
    if (this.current === 'failed' || this.current === 'disposed') return;
    const wasReady = this.current === 'ready';
    this.current = 'lost';
    this.cancelTask();
    this.queued = null;
    this.generation += 1;
    this.arm();
    if (wasReady) this.steps.emit('lost');
  }

  /** Start one macrotask after webglcontextrestored or after visibility returns. */
  restored(): void {
    if (this.current !== 'lost') return;
    this.queued = 'restore';
    this.arm();
  }

  /** Stops every timer and rejects every waiter. */
  dispose(): void {
    this.disarm();
    this.current = 'disposed';
    this.generation += 1;
    this.flush(this.ended());
  }

  private begin(action: 'restore' | 'recreate'): void {
    const generation = this.generation;
    this.current = action === 'restore' ? 'restoring' : 'recreating';
    const event = action === 'restore' ? 'restored' : 'recreated';
    this.steps[action](this.alive(generation)).then(
      () => this.settle(generation, event),
      (cause: unknown) => this.recover(generation, cause),
    );
  }

  private settle(generation: number, event: 'restored' | 'recreated'): void {
    if (generation !== this.generation) return;
    this.disarm();
    this.current = 'ready';
    this.flush(null);
    this.steps.emit(event);
  }

  private recover(generation: number, cause: unknown): void {
    if (generation !== this.generation) return;
    this.generation += 1;
    if (this.steps.lifecycle?.visibility === 'hidden') {
      // An in-flight rebuild may have replaced only part of the GPU state.
      // Try a fresh canvas on return with the same visible time remaining.
      this.current = 'recreating';
      this.queued = 'recreate';
      return;
    }
    this.disarm();
    this.why = describe(cause);
    const now = this.steps.now();
    this.failures = [
      ...this.failures.filter((at) => now - at < RESTORE_POLICY.windowS),
      now,
    ];
    if (this.failures.length >= RESTORE_POLICY.failures) {
      this.current = 'failed';
      this.flush(this.ended());
      this.steps.emit('failed');
      return;
    }
    this.arm();
    this.begin('recreate');
  }

  private alive(generation: number): () => boolean {
    return () => generation === this.generation;
  }

  /** Repeated losses and lifecycle notifications share one visible deadline. */
  private arm(): void {
    const { lifecycle } = this.steps;
    this.unwatch ??= lifecycle?.on(() => this.arm());
    if (lifecycle?.visibility === 'hidden') {
      if (this.timer !== null) {
        const elapsed = this.steps.now() * 1000 - this.startedMs;
        this.remainingMs = Math.max(0, this.remainingMs - elapsed);
      }
      this.stopTimers();
      return;
    }
    if (this.timer === null) this.deadline();
    const action = this.queued;
    if (action === null || this.task !== null) return;
    const generation = this.generation;
    this.task = setTimeout(() => {
      if (generation !== this.generation) return;
      this.task = null;
      this.queued = null;
      this.begin(action);
    }, 0);
  }

  private deadline(): void {
    this.startedMs = this.steps.now() * 1000;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.recover(
        this.generation,
        new Error(
          `the GPU did not draw again within ${RESTORE_POLICY.deadlineS} s of the loss`,
        ),
      );
    }, this.remainingMs);
  }

  private cancelTask(): void {
    if (this.task !== null) clearTimeout(this.task);
    this.task = null;
  }

  private stopTimers(): void {
    this.cancelTask();
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private disarm(): void {
    this.stopTimers();
    this.queued = null;
    this.unwatch?.();
    this.unwatch = undefined;
    this.remainingMs = RESTORE_POLICY.deadlineS * 1000;
  }

  /** Resolves every waiter, or rejects them all with `error`. */
  private flush(error: Error | null): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const waiter of waiters)
      if (error === null) waiter.resolve();
      else waiter.reject(error);
  }

  private ended(): Error {
    return new Error(
      `the render host is ${this.current}${this.why === null ? '' : `: ${this.why}`}`,
    );
  }
}

/**
 * Runs `draw` and counts the shader programs that failed to link meanwhile.
 * Pixi only logs a failed link (pixijs/pixijs#12281 leaves some drivers
 * unable to link after a restore), so the host draws once under this watch
 * before it opens the gate, and recreates on a count above 0.
 */
export function unlinkedDuring(
  gl: WebGL2RenderingContext,
  draw: () => void,
): number {
  let failed = 0;
  const read = gl.getProgramParameter.bind(gl);
  gl.getProgramParameter = (program: WebGLProgram, name: GLenum): unknown => {
    const value: unknown = read(program, name);
    if (name === gl.LINK_STATUS && value === false) failed += 1;
    return value;
  };
  try {
    draw();
  } finally {
    Reflect.deleteProperty(gl, 'getProgramParameter');
  }
  return failed;
}
