/**
 * The frame pump: what one display frame does for the level being played.
 * The Runner stamps input and steps ticks (each tick: presenter ticks, its
 * cues, its outcomes), then the governor chooses the surface, the
 * presenters frame, the UI snapshot is taken and the stage renders.
 */

import { type ClockPort, type SignalSource, stateHash } from '@kiln/core';
import type { Platform } from '@kiln/platform';
import { PresentationCadence } from './cadence.ts';
import type { CuePlanner } from './cues.ts';
import type { GameDef, GameTypes, HostRender, Layout } from './game.ts';
import type { Level } from './level.ts';
import type { HostCommand, PlatformEvent } from './reducer.ts';
import type { Scene } from './scene.ts';

/** The level of a run of `G`. */
export type RunLevel<G extends GameTypes> = Level<
  G['state'],
  G['action'],
  G['event'],
  G['options']
>;

/** What the pump works with: the game, the render host, the cue planner, the UI signal, and where its events go. */
export interface PumpParts<G extends GameTypes, R extends HostRender> {
  readonly def: GameDef<G, R>;
  readonly render: R;
  readonly platform: Pick<Platform, 'deviceClass' | 'frames' | 'powerSaving'>;
  readonly cues: CuePlanner<G['state'], G['event']>;
  readonly scene: Scene<G>;
  /** The run's clock, which each level's start zeroes once tick 0's views are built. */
  readonly clock: ClockPort;
  readonly ui: SignalSource<G['ui'] | null>;
  /** DEV and e2e: every STATE_CHECK_FRAMES-th frame throws when the frame phase changed the sim state. */
  readonly check: boolean;
  /** Run one frame inside the host’s error boundary. */
  readonly present: (ms: number) => void;
  /** A live result may retire. A replay must still check the entire tape. */
  ended(): boolean;
  dispatch(e: PlatformEvent | HostCommand): void;
}

/** Frames between two checks that the frame phase left the sim state alone. */
export const STATE_CHECK_FRAMES = 30;

/** Frames one level at a time. */
export class FramePump<G extends GameTypes, R extends HostRender> {
  private readonly parts: PumpParts<G, R>;
  private level: RunLevel<G> | null = null;
  private frames = 0;
  private frameEnd: (() => void) | null = null;
  private restEnd: (() => void) | null = null;
  private readonly cadence: PresentationCadence | null;
  private transitioned = false;
  private undrawn = false;
  private pendingSurface: Layout | null = null;

  constructor(parts: PumpParts<G, R>) {
    this.parts = parts;
    this.cadence =
      parts.platform.deviceClass === 'mobile'
        ? new PresentationCadence()
        : null;
  }

  /** A real pause or a covered stage ended. Ignore the gap for quality decisions. */
  resume(): void {
    if (this.restEnd) this.wake();
    this.cadence?.reset();
    this.parts.render.loaded(this.parts.platform.frames.now(), 'resume');
  }

  /** Plays `level` from tick 0: create's events ticked, the clock zeroed, then tick 0 cued and its UI snapshot taken. */
  start(level: RunLevel<G>): void {
    const { scene, cues, clock, ui, def } = this.parts;
    this.level = level;
    this.cadence?.reset();
    this.transitioned = false;
    this.undrawn = false;
    this.pendingSurface = null;
    cues.seed = level.seed;
    scene.tick(level.view, level.created, 0, 0, level.seed);
    // Tick 0's views can take long to build (a first GPU warm-up): time starts once they are, so the build is no frame gap, and tick 0's cues are placed on that time.
    clock.rebase(0);
    cues.tick(0, def.sim.hz, level.created, level.view);
    this.outcomes(level.created);
    ui.set(def.ui(level.view, null));
    this.wake();
  }

  /** Input needs the new bounds at once. A turn can arrive after the draw,
   * so only clear the WebGL surface once the next paint can replace it. */
  relayout(viewport: Layout): void {
    this.parts.scene.layout(viewport);
    this.pendingSurface = viewport;
    if (this.restEnd) this.wake();
  }

  /** No level while the next one loads: frames only pump the render host. */
  stop(): void {
    this.level = null;
    if (this.restEnd) this.wake();
  }

  /** No display callback or pending redraw can survive a failed or disposed run. */
  disconnect(): void {
    this.frameEnd?.();
    this.frameEnd = null;
    this.restEnd?.();
    this.restEnd = null;
  }

  private readonly wake = (): void => {
    this.restEnd?.();
    this.restEnd = null;
    this.frameEnd ??= this.parts.platform.frames.onFrame(this.parts.present);
  };

  private rest() {
    const { scene, platform, render } = this.parts;
    if (!scene.still || !this.frameEnd || platform.frames.holding) return;
    if (this.parts.ended()) this.level = null;
    else if (!this.level?.runner.paused) return;
    if (render.uploads.pendingBytes) return;
    this.frameEnd();
    this.frameEnd = null;
    this.restEnd = render.on('work', this.wake);
  }

  /** One display frame stamped `ms`; returns the ticks it stepped. */
  frame(ms: number): number {
    const { render, scene, ui, def } = this.parts;
    const resized = this.pendingSurface !== null;
    if (this.pendingSurface) {
      render.resize(this.pendingSurface);
      this.pendingSurface = null;
    }
    const level = this.level;
    if (level === null) {
      render.render();
      this.rest();
      return 0;
    }
    const result = level.runner.frame(this.onTick);
    if (result.stall === 'rebased') this.parts.cues.cancel();
    if (result.stall === 'paused') this.parts.dispatch({ type: 'stall' });
    const s = level.view;
    const paused = level.runner.paused;
    const before = this.hashFor(level);
    const wasCovered = scene.covered;
    const present = this.due(ms, paused, resized);
    this.transitioned = false;
    this.undrawn ||= result.stepped > 0;
    const tier = this.displayTier(ms, level, present);
    scene.frame(s, result.ctx, tier, paused, level.runner.preview, present);
    ui.set(def.ui(s, ui.get()));
    if (before !== null && before !== this.hashFor(level, true))
      throw new Error(
        `[AGENT FIX]: a presenter's frame or GameDef.ui changed the sim state at tick ${result.ctx.tick}; they read the state the host hands them, never write it.`,
      );
    const presented = this.needsPaint(present, paused, wasCovered);
    render.render(presented);
    this.rest();
    return result.stepped;
  }

  // Pause can arrive between presentations. Keep the previous callback's
  // undrawn step until the final pose is on screen.
  private needsPaint(present: boolean, paused: boolean, wasCovered: boolean) {
    if (!present) return false;
    const changed = this.undrawn;
    this.undrawn = false;
    if (this.parts.scene.covered) return false;
    if (wasCovered) this.resume();
    return wasCovered || !paused || changed;
  }

  private due(ms: number, paused: boolean, resized: boolean) {
    const cadence = this.cadence;
    if (!cadence) return true;
    if (
      paused ||
      this.parts.scene.covered ||
      this.parts.platform.frames.holding
    ) {
      cadence.reset();
      return true;
    }
    return cadence.due(
      ms,
      resized || this.transitioned,
      this.parts.platform.powerSaving?.get() ?? false,
    );
  }

  /** Judge intervals only while drawing. A new resolution has to precede both the presenter and this frame's paint. */
  private displayTier(ms: number, level: RunLevel<G>, present: boolean) {
    const { scene, render, def } = this.parts;
    if (!present || level.runner.paused || scene.covered)
      return render.quality.get();
    return render.govern(ms, def.calm(level.view), this.cadence?.hz);
  }

  /** After each tick the Runner steps: presenter ticks, cues, outcomes. */
  private readonly onTick = (
    tick: number,
    events: readonly G['event'][],
    _s: G['state'],
    inFrame: number,
  ): void => {
    const level = this.level;
    if (level === null) return;
    this.parts.scene.tick(level.view, events, tick, inFrame, level.seed);
    this.parts.cues.tick(tick, this.parts.def.sim.hz, events, level.view);
    this.outcomes(events);
  };

  /** Hands each event's outcome to the run; a death first stops the voices not started yet. */
  private outcomes(events: readonly G['event'][]): void {
    const level = this.level;
    if (level === null) return;
    for (const ev of events) {
      const outcome = this.parts.def.outcome(ev, level.view);
      if (outcome === 'death') this.parts.cues.cancel();
      if (outcome !== null) {
        this.transitioned = true;
        this.parts.dispatch({ type: 'outcome', outcome });
      }
    }
  }

  /**
   * The state's hash on a checked frame (counting the frame unless
   * `again`, the hash after the frame phase), else null.
   */
  private hashFor(level: RunLevel<G>, again = false): string | null {
    if (!this.parts.check) return null;
    if (!again) this.frames += 1;
    if (this.frames % STATE_CHECK_FRAMES !== 0) return null;
    return stateHash(level.view, this.parts.def.sim.hash);
  }
}
