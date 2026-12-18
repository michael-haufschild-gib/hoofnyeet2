import type { DeepReadonly } from '../../../../packages/core/src/index';
import {
  type FrameInfo,
  type GameTypes,
  LEGACY_MAX_DT,
  type Layout,
  type Presenter,
  type TickInfo,
  type ViewContext,
} from '../../../../packages/host/src/index';
import type { RenderHost } from '../../../../packages/render/src/index';
import { FurySession } from '../session';
import type { FuryEvent, FuryState } from '../sim/types/types';
import { type FuryKit, liveFury } from './context';

/** What of Fury's GameTypes a presenter reads: the sim's state and events. */
type Drawn = GameTypes & {
  readonly state: FuryState;
  readonly event: FuryEvent;
};

/**
 * Fury's one presenter, the legacy adapter of design section 3.3: the views
 * of games/fury/src/session.ts, built anew on the page's renderer for every
 * level the host starts (its tick 0, at the start and at each Again), told
 * each tick's events, and moved on once a frame by min(LEGACY_MAX_DT, ticks
 * stepped since the last frame / hz), as they were before presenters. On
 * the audio clock each running frame keeps the music on the host's time
 * (games/fury/src/view/context.ts#HostSound).
 */
export class FuryScene implements Presenter<Drawn> {
  readonly name = 'fury';
  private readonly render: RenderHost;
  private readonly kit: FuryKit;
  private readonly follows: boolean;
  private size: Layout;
  private stepped = 0;

  /** The scene of `kit` on `ctx`'s render host, laid out on its viewport; its music `follows` the host's clock or not (held frames). */
  constructor(ctx: ViewContext<RenderHost>, kit: FuryKit, follows: boolean) {
    this.render = ctx.render;
    this.kit = kit;
    this.follows = follows;
    this.size = ctx.layout.get();
  }

  tick(
    s: DeepReadonly<FuryState>,
    events: readonly FuryEvent[],
    t: TickInfo,
  ): void {
    const live = liveFury(s);
    if (t.tick === 0) this.begin(live);
    else this.stepped += 1;
    const session = this.kit.session;
    if (session !== null) for (const ev of events) session.handle(live, ev);
  }

  frame(s: DeepReadonly<FuryState>, f: FrameInfo): void {
    // Ticks, not the sim's own time, which stops when the pony dies.
    if (this.follows && !f.paused) this.kit.sound.follow(f.tick / f.hz);
    const dt = Math.min(LEGACY_MAX_DT, this.stepped / f.hz);
    this.stepped = 0;
    this.kit.session?.update(liveFury(s), dt);
  }

  layout(l: Layout): void {
    this.size = l;
    this.kit.session?.resize(l.width, l.height);
  }

  dispose(): void {
    this.kit.session?.dispose();
    this.kit.session = null;
    this.kit.art.dispose();
  }

  /**
   * A level starts at `s`: fresh views, then FurySound's clock zeroed, as
   * the host's is once tick 0's views are built.
   */
  private begin(s: FuryState): void {
    this.kit.session?.dispose();
    this.stepped = 0;
    this.kit.session = new FurySession(this.render, this.size, this.kit, s);
    this.kit.sound.startClock();
  }
}
