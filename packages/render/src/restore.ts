/**
 * The render host's life through context losses: lost, then restored one
 * macrotask after the browser's webglcontextrestored (Pixi restores its own
 * systems first), recreated on a fresh canvas when a restore fails, and
 * failed after RESTORE_POLICY.failures failures in RESTORE_POLICY.windowS.
 */

/** The limits of a restore, in seconds and counts. */
export const RESTORE_POLICY = Object.freeze({
  /**
   * Seconds from a loss until the host must draw again: a restore or
   * recreate still unfinished then counts as a failure, which recreates.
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
  private readonly byEvent = new Map<RenderEvent, Set<() => void>>();

  /** Calls `fn` on every `event` until the returned function is called. */
  on(event: RenderEvent, fn: () => void): () => void {
    const set = this.byEvent.get(event) ?? new Set();
    this.byEvent.set(event, set);
    const listener = () => fn();
    set.add(listener);
    return () => set.delete(listener);
  }

  /** Tells every listener of `event`; a listener's throw is reported uncaught and costs no other its call. */
  emit(event: RenderEvent): void {
    for (const listener of Array.from(this.byEvent.get(event) ?? []))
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
    this.generation += 1;
    this.arm();
    if (wasReady) this.steps.emit('lost');
  }

  /** The canvas fired webglcontextrestored; the restore starts one macrotask later. */
  restored(): void {
    if (this.current !== 'lost') return;
    const generation = this.generation;
    setTimeout(() => this.begin(generation), 0);
  }

  /** Stops every timer and rejects every waiter. */
  dispose(): void {
    this.disarm();
    this.current = 'disposed';
    this.generation += 1;
    this.flush(this.ended());
  }

  private begin(generation: number): void {
    if (generation !== this.generation || this.current !== 'lost') return;
    this.current = 'restoring';
    this.steps.restore(this.alive(generation)).then(
      () => this.settle(generation, 'restored'),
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
    this.current = 'recreating';
    const next = this.generation;
    this.arm();
    this.steps.recreate(this.alive(next)).then(
      () => this.settle(next, 'recreated'),
      (error: unknown) => this.recover(next, error),
    );
  }

  private alive(generation: number): () => boolean {
    return () => generation === this.generation;
  }

  /** Starts the deadline of the recovery under way, unless one runs. */
  private arm(): void {
    if (this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.recover(
        this.generation,
        new Error(
          `the GPU did not draw again within ${RESTORE_POLICY.deadlineS} s of the loss`,
        ),
      );
    }, RESTORE_POLICY.deadlineS * 1000);
  }

  private disarm(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer);
    this.timer = null;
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
