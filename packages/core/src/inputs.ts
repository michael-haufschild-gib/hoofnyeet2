/**
 * The Runner's queue of raw inputs: each action with its event time (or none
 * for an untimed UI command), in arrival order, resolved to a tick every
 * frame. Stored in reused arrays, so a frame allocates nothing.
 */

import type { InputLogWriter } from './log.ts';
import type { ClockPort } from './sim.ts';

/** Marks an entry applied or dropped this frame; compact() removes it. */
const APPLIED = -1;

/** An untimed command not yet resolved, a timed input, an untimed command with its tick fixed. */
const UNTIMED = 0;
const TIMED = 1;
const FIXED = 2;

/** Raw inputs in arrival order (which is their sequence order). */
export class InputQueue<A> {
  /** Arrivals still waiting for the next tick. Reused across frames. */
  readonly preview: A[] = [];
  private actions: (A | undefined)[] = [];
  private eventMs = new Float64Array(16);
  private timed = new Uint8Array(16);
  private due = new Float64Array(16);
  private count = 0;

  /** How many inputs wait for their tick. */
  get size(): number {
    return this.count;
  }

  /** Queues `action`, stamped `eventMs`, or untimed when null. */
  push(action: A, eventMs: number | null): void {
    if (this.count === this.eventMs.length) this.grow();
    const i = this.count;
    this.actions[i] = action;
    this.eventMs[i] = eventMs ?? 0;
    this.timed[i] = eventMs === null ? UNTIMED : TIMED;
    this.due[i] = 0;
    this.count = i + 1;
  }

  /** Resume commands belong to the first tick after the pause, regardless of frame length. */
  onResume(action: A, tick: number): void {
    const index = this.count;
    this.push(action, null);
    this.timed[index] = FIXED;
    this.due[index] = tick;
  }

  /**
   * Forgets every queued input; returns how many were still waiting, leaving
   * out those applied or dropped earlier in this frame (not yet compacted).
   */
  clear(): number {
    this.clearPreview();
    let dropped = 0;
    for (let i = 0; i < this.count; i += 1) {
      if (this.due[i] !== APPLIED) dropped += 1;
      this.actions[i] = undefined;
    }
    this.count = 0;
    return dropped;
  }

  /** Keep the backing store warm even when a long chord spans just one frame. */
  private clearPreview(): void {
    while (this.preview.length > 0) this.preview.pop();
  }

  /**
   * Gives each input its tick: max(tick + 1, ceil(t * hz)). A timed input's
   * t is the clock time of its event, worked out again every frame, so a
   * rebase moves it with the clock; one at or before `floorS` fell in a
   * skipped or paused span and is dropped. An untimed command's t is `now`
   * of the first frame that sees it, and its tick stays fixed from then on.
   * Returns how many were dropped.
   * @hot
   */
  resolve(
    clock: ClockPort,
    tick: number,
    hz: number,
    now: number,
    floorS: number,
  ): number {
    this.clearPreview();
    let dropped = 0;
    for (let i = 0; i < this.count; i += 1) {
      const kind = this.timed[i];
      if (kind === TIMED)
        dropped += this.stamp(
          i,
          clock.at(this.eventMs[i] ?? 0),
          tick,
          hz,
          floorS,
          now,
        );
      else if (kind === UNTIMED) {
        this.due[i] = Math.max(tick + 1, Math.ceil(now * hz));
        this.timed[i] = FIXED;
      }
    }
    return dropped;
  }

  /**
   * Gives timed input `i`, at clock time `t`, its tick; returns 1 when it
   * falls at or before `floorS` and is dropped, else 0.
   * @hot
   */
  private stamp(
    i: number,
    t: number,
    tick: number,
    hz: number,
    floorS: number,
    now: number,
  ): number {
    if (t <= floorS) {
      this.due[i] = APPLIED;
      return 1;
    }
    // Converting an absolute millisecond stamp to clock seconds can leave an
    // exact boundary a few floating-point steps above its tick.
    const stampS = (this.eventMs[i] ?? 0) / 1000;
    const roundoffS =
      4 * Number.EPSILON * Math.max(1, Math.abs(stampS), Math.abs(t));
    const due = Math.max(tick + 1, Math.ceil((t - roundoffS) * hz));
    this.due[i] = due;
    const action = this.actions[i];
    if (t <= now && due > now * hz && action !== undefined)
      this.preview.push(action);
    return 0;
  }

  /**
   * Moves the inputs due at `tick` into `batch`, in sequence order, and
   * tells `writer` each one as it is applied.
   * @hot
   */
  take(tick: number, batch: A[], writer: InputLogWriter<A> | null): void {
    for (let i = 0; i < this.count; i += 1) {
      const action = this.actions[i];
      if (this.due[i] !== tick || action === undefined) continue;
      batch.push(action);
      writer?.input(tick, action);
      this.due[i] = APPLIED;
    }
  }

  /**
   * Removes applied and dropped inputs, keeping the waiting ones in order.
   * @hot
   */
  compact(): void {
    let kept = 0;
    for (let i = 0; i < this.count; i += 1) {
      if (this.due[i] === APPLIED) continue;
      this.actions[kept] = this.actions[i];
      this.eventMs[kept] = this.eventMs[i] ?? 0;
      this.timed[kept] = this.timed[i] ?? UNTIMED;
      this.due[kept] = this.due[i] ?? 0;
      kept += 1;
    }
    for (let i = kept; i < this.count; i += 1) this.actions[i] = undefined;
    this.count = kept;
  }

  private grow(): void {
    const size = this.eventMs.length * 2;
    const eventMs = new Float64Array(size);
    const timed = new Uint8Array(size);
    const due = new Float64Array(size);
    eventMs.set(this.eventMs);
    timed.set(this.timed);
    due.set(this.due);
    this.eventMs = eventMs;
    this.timed = timed;
    this.due = due;
  }
}
