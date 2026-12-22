/**
 * The scene: a game's presenters, ticked with the sim and framed with the
 * display, and the reused TickInfo and FrameInfo they read.
 */

import {
  type DeepReadonly,
  type FrameContext,
  type Json,
  type Stream,
  stream,
  type Tier,
} from '@kiln/core';
import type {
  FrameInfo,
  GameTypes,
  Layout,
  Presenter,
  TickInfo,
} from './game.ts';

/** The TickInfo every tick reuses. */
class TickView implements TickInfo {
  tick = 0;
  inFrame = 0;
  /** The level's view seed. */
  seed = 0;
  readonly hz: number;

  constructor(hz: number) {
    this.hz = hz;
  }

  rng(label: string, ...keys: number[]): Stream {
    return stream(this.seed, `view:${label}`, this.tick, ...keys);
  }
}

/** The FrameInfo every frame reuses. */
class FrameView implements FrameInfo {
  tick = 0;
  preview: readonly Json[] = [];
  alpha = 0;
  simTime = 0;
  renderTime = 0;
  tier: Tier = 0;
  paused = false;
  layout: Layout;
  readonly hz: number;

  constructor(hz: number, layout: Layout) {
    this.hz = hz;
    this.layout = layout;
  }
}

/** A game's presenters in update order. */
export class Scene<G extends GameTypes> {
  private readonly presenters: readonly Presenter<G>[];
  private readonly ticks: TickView;
  private readonly frames: FrameView;
  /** All presenters declined automatic redraw on the last frame. */
  covered = false;
  /** Every presenter can rest on pause or has retired behind a final report. */
  still = false;

  /** The presenters GameDef.scene made, for a sim at `hz`, laid out on `layout`. */
  constructor(presenters: readonly Presenter<G>[], hz: number, layout: Layout) {
    this.presenters = presenters;
    this.ticks = new TickView(hz);
    this.frames = new FrameView(hz, layout);
  }

  /** Tick `tick` (the `inFrame`-th of its frame) with its events, at the level's `seed`. */
  tick(
    s: DeepReadonly<G['state']>,
    events: readonly G['event'][],
    tick: number,
    inFrame: number,
    seed: number,
  ): void {
    const t = this.ticks;
    t.tick = tick;
    t.inFrame = inFrame;
    t.seed = seed;
    for (const presenter of this.presenters) presenter.tick?.(s, events, t);
  }

  /** Run every presenter, skipping automatic redraw only if all are covered. */
  frame(
    s: DeepReadonly<G['state']>,
    ctx: FrameContext,
    tier: Tier,
    paused: boolean,
    preview: readonly Json[],
    present: boolean,
  ): void {
    const f = this.frames;
    f.tick = ctx.tick;
    f.alpha = ctx.alpha;
    f.simTime = ctx.simTime;
    f.renderTime = ctx.renderTime;
    f.tier = tier;
    f.paused = paused;
    f.preview = preview;
    if (!present) {
      for (const presenter of this.presenters) presenter.between?.(s, f);
      return;
    }
    this.covered = this.presenters.length > 0;
    this.still = this.covered;
    const resting = paused ? 'still' : 'retired';
    for (const presenter of this.presenters) {
      const pose = presenter.frame(s, f);
      if (pose !== 'covered' && pose !== 'retired') this.covered = false;
      if (pose !== resting) this.still = false;
    }
  }

  /** A new layout, for frames from now on and for every presenter that lays out. */
  layout(l: Layout): void {
    this.frames.layout = l;
    for (const presenter of this.presenters) presenter.layout?.(l);
  }

  /** Again: the run starts over at `s`. */
  reset(s: DeepReadonly<G['state']>): void {
    this.covered = false;
    this.still = false;
    for (const presenter of this.presenters) presenter.reset?.(s);
  }
}
