/**
 * Acts: short-lived pictures, each posed by how far through its life it is,
 * after Fury's quarry:lib/fury/view/gear/acts.ts. An act is keyed by the
 * tick it started on, so its pose at a frame depends on ticks alone.
 */

import type { FrameContext } from '@kiln/core';
import type { Container } from 'pixi.js';

/** When a frame is drawn: its latest tick, how far towards the next (0 to 1), and ticks per second. */
export type FrameTime = Pick<FrameContext, 'tick' | 'alpha' | 'hz'>;

/** One act on the stage. */
interface Act {
  readonly start: number;
  readonly span: number;
  readonly view: Container;
  readonly pose: (k: number) => void;
  readonly done: (() => void) | null;
}

/** Seconds from tick `start` to frame `f`. */
export function secondsSince(start: number, f: FrameTime): number {
  return (f.tick + f.alpha - start) / f.hz;
}

/** Short-lived pictures in one layer, each posed by its share of its life. */
export class Acts {
  private acts: Act[] = [];
  private readonly layer: Container;

  /** Acts drawn into `layer`. */
  constructor(layer: Container) {
    this.layer = layer;
  }

  /** Acts playing now. */
  get count(): number {
    return this.acts.length;
  }

  /**
   * Shows `view` from tick `start` for `span` seconds. Each frame calls
   * `pose` with its share of the span, 0 to 1 (0 at once); the first frame
   * at or past the end calls `done` and destroys `view` with its children.
   */
  play(
    start: number,
    span: number,
    view: Container,
    pose: (k: number) => void,
    done?: () => void,
  ): void {
    if (!(span > 0))
      throw new RangeError(
        `[AGENT FIX]: an act lasts more than 0 seconds, not ${span}.`,
      );
    this.layer.addChild(view);
    pose(0);
    this.acts.push({ start, span, view, pose, done: done ?? null });
  }

  /**
   * Poses every act for frame `f`, and finishes those whose span ran out.
   * A pose or done may play another act: one played from a pose is posed
   * for `f` in the same frame.
   */
  frame(f: FrameTime): void {
    const ended: Act[] = [];
    for (let i = 0; i < this.acts.length; i += 1) {
      const act = this.acts[i];
      if (act === undefined) continue;
      const k = secondsSince(act.start, f) / act.span;
      if (k < 1) act.pose(Math.max(0, k));
      else ended.push(act);
    }
    if (ended.length === 0) return;
    this.acts = this.acts.filter((act) => !ended.includes(act));
    for (const act of ended) {
      act.done?.();
      act.view.destroy({ children: true });
    }
  }

  /** Removes every act without finishing it. */
  clear(): void {
    const acts = this.acts;
    this.acts = [];
    for (const act of acts) act.view.destroy({ children: true });
  }

  /** Clears, for a scope that owns it. */
  destroy(): void {
    this.clear();
  }
}
