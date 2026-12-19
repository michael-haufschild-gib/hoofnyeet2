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
import { FuryCues } from '../audio/player';
import { FurySession } from '../session';
import { venueAt } from '../sim/content/venues';
import type { FuryEvent, FuryState } from '../sim/types/types';
import { type FuryKit, liveFury } from './context';
import { venuePainting } from './players/program';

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
 * stepped since the last frame / hz), as they were before presenters, the
 * attackers drawn at the frame's render time. On the audio clock each
 * running frame keeps the music on the host's time
 * (games/fury/src/audio/music.ts#FuryMusic).
 */
export class FuryScene implements Presenter<Drawn> {
  readonly name = 'fury';
  private readonly render: RenderHost;
  private readonly kit: FuryKit;
  private readonly cues: FuryCues;
  private readonly follows: boolean;
  private size: Layout;
  private stepped = 0;
  private untilStream = 0;

  /** The scene of `kit` on `ctx`'s render host and cue player, laid out on its viewport; its music `follows` the host's clock or not (held frames). */
  constructor(ctx: ViewContext<RenderHost>, kit: FuryKit, follows: boolean) {
    this.render = ctx.render;
    kit.art.attach(ctx.render);
    this.kit = kit;
    this.cues = new FuryCues(ctx.cues, kit.audio);
    this.follows = follows;
    this.size = ctx.layout.get();
  }

  tick(
    s: DeepReadonly<FuryState>,
    events: readonly FuryEvent[],
    t: TickInfo,
  ): void {
    const live = liveFury(s);
    const music = this.kit.audio.music;
    this.cues.at(t.tick, s);
    if (t.tick === 0) this.begin(live);
    else {
      this.stepped += 1;
      if (t.inFrame === 0) music.mark();
    }
    this.kit.session?.handle(live, events);
    // The host zeroes its clock as soon as tick 0 is staged: the music's goes with it, the track tick 0 cued with them.
    if (t.tick === 0) music.begin();
  }

  frame(s: DeepReadonly<FuryState>, f: FrameInfo): void {
    // Render time stops with the sim's when the pony dies; the ticks go on, and so does the music.
    if (this.follows && !f.paused)
      this.kit.audio.music.follow(Math.max(f.renderTime, f.tick / f.hz));
    const live = liveFury(s);
    if (!f.paused && live.phase === 'travel') this.backdrop(live, f.hz);
    const dt = Math.min(LEGACY_MAX_DT, this.stepped / f.hz);
    this.stepped = 0;
    this.kit.session?.update(live, f.renderTime, dt, f.preview);
    if (!f.paused && this.untilStream > 0 && --this.untilStream === 0)
      this.kit.session?.stream(live);
  }

  /** The middle of the bus ride leaves the perk choice and the new ground print separate. */
  private backdrop(s: FuryState, hz: number) {
    const age = Math.round((s.time - s.since) * hz);
    const middle = Math.round(0.9 * hz);
    if (age < middle || age - this.stepped >= middle) return;
    const path = venuePainting(venueAt(s.route, s.stop + 1));
    const { art } = this.kit;
    if (art.ready(path)) this.render.uploads.stageBackdrop(art.get(path));
  }

  layout(l: Layout): void {
    this.size = l;
    this.kit.session?.resize(l);
  }

  dispose(): void {
    this.kit.session?.dispose();
    this.kit.session = null;
    this.kit.audio.pin([]);
    this.kit.art.dispose();
  }

  /** A level starts at `s`: the music waits for the new time, and the views are built fresh. */
  private begin(s: FuryState): void {
    this.kit.session?.dispose();
    this.stepped = 0;
    this.kit.audio.music.restart();
    const { art, audio } = this.kit;
    const kit = { art, audio, cues: this.cues };
    this.kit.session = new FurySession(this.render, this.size, kit, s);
    // The pump draws after frame() returns. A held run instead waits for assets before advancing.
    if (this.follows) this.untilStream = 2;
    else this.kit.session.stream(s);
  }
}
