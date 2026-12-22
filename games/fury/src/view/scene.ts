import type {
  CapsPort,
  DeviceClass,
  DeepReadonly,
} from '../../../../packages/core/src/index';
import {
  type FrameInfo,
  type GameTypes,
  LEGACY_MAX_DT,
  type Layout,
  type Presenter,
  type TickInfo,
  type ViewContext,
} from '../../../../packages/host/src/index';
import {
  LabelFont,
  type RenderHost,
} from '../../../../packages/render/src/index';
import type { Platform } from '../../../../packages/platform/src/index';
import { WeaponPrograms } from './fx/armoury';
import { offerVerdict } from './gear/loot';
import { BeltGravity } from './controls/gravity';
import { FURY_LETTERS } from './controls/print';
import { FuryCues } from '../audio/player';
import type { ScrapRecord } from './demolition/board';
import { retryWaiting } from '../sim/retry';
import { PHASE_TIME, STEP } from '../sim/tuning';
import { venueAt } from '../sim/content/venues';
import type { Demolition } from '../sim/types/demolition';
import type { FuryEvent, FuryState } from '../sim/types/types';
import { type FuryKit, liveFury } from './context';
import { venuePainting } from './players/program';

const NO_TAPS: readonly [] = [];
// Give the departing cast a whole clear of actual animation, even after a hitch.
const SETTLE_TICKS = Math.round(PHASE_TIME.clear / STEP);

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
  private readonly weapons = new WeaponPrograms();
  private readonly kit: FuryKit;
  private readonly cues: FuryCues;
  private readonly follows: boolean;
  private readonly device: DeviceClass;
  private readonly motion: CapsPort['motion'];
  private readonly best;
  private readonly gravity: BeltGravity;
  private size: Layout;
  private stepped = 0;
  private trayTicks = 0;
  private responding = false;
  private pausedTier: FrameInfo['tier'] | undefined;
  private boarded: string | undefined;

  /** The scene of `kit` on `ctx`'s render host and cue player, laid out on its viewport; its music `follows` the host's clock or not (held frames). */
  constructor(
    ctx: ViewContext<RenderHost>,
    kit: FuryKit,
    follows: boolean,
    page: Pick<Platform, 'deviceClass' | 'caps'>,
    best?: (round: Readonly<Demolition>) => ScrapRecord,
  ) {
    this.render = ctx.render;
    this.kit = kit;
    this.cues = new FuryCues(ctx.cues, kit.audio);
    this.follows = follows;
    this.device = page.deviceClass;
    this.motion = page.caps.motion;
    this.best = best;
    this.gravity = new BeltGravity(this.motion);
    this.size = ctx.layout.get();
    // Again rebuilds the labels at the same glyph resolution. Keep their
    // pages until the host disposes this presenter and then its run.
    kit.art.attach(ctx.render);
    const scope = ctx.render.scope('run');
    scope.own(new LabelFont(FURY_LETTERS, 1));
    const refresh = () => this.refresh();
    scope.onDispose(ctx.render.on('restored', refresh));
    scope.onDispose(ctx.render.on('recreated', refresh));
  }

  private refresh() {
    this.pausedTier = undefined;
    this.trayTicks = 0;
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
      this.responding ||= events.length > 0;
      if (t.inFrame === 0) music.mark();
    }
    this.read(live, events);
    if (t.tick === 0) music.begin(this.follows ? 'live' : 'immediate');
  }

  private read(live: FuryState, events: readonly FuryEvent[]) {
    if (events.length) this.trayTicks = 0;
    else if (
      this.covered(live, 'dead') ||
      (this.trayTicks >= SETTLE_TICKS && this.covered(live, 'pick'))
    )
      return;
    const round = live.demolition;
    const entering = round && live.step === live.levelStep;
    if (entering) this.kit.audio.music.demolition(live);
    const previous = entering ? (this.best?.(round) ?? null) : null;
    this.kit.session?.handle(live, events, previous);
  }

  private covered(s: FuryState, phase: 'dead' | 'pick') {
    return s.phase === phase && this.kit.covered.get() === s;
  }

  private quietTray(s: FuryState, f: FrameInfo, tray: boolean) {
    if (
      !tray ||
      f.paused ||
      f.preview.length ||
      this.responding ||
      s.enemies.length ||
      s.missiles.length ||
      s.strikes.length ||
      s.meter.special ||
      s.meter.guard ||
      s.meter.sweep.until > s.time ||
      s.meter.detonationTick !== undefined
    ) {
      this.trayTicks = 0;
      return false;
    }
    if (this.trayTicks >= SETTLE_TICKS) return true;
    this.trayTicks += Math.min(this.stepped, LEGACY_MAX_DT * f.hz);
    return false;
  }

  between(s: DeepReadonly<FuryState>, f: FrameInfo): void {
    // After a death only a late join still needs the advancing tick time.
    if (this.follows && !f.paused)
      this.kit.audio.music.follow(
        Math.max(f.renderTime, f.tick / f.hz),
        s.phase,
      );
  }

  frame(
    s: DeepReadonly<FuryState>,
    f: FrameInfo,
  ): void | 'covered' | 'still' | 'retired' {
    this.between(s, f);
    const live = liveFury(s);
    if (!f.paused) this.stagePictures(live, f);
    const tray = this.covered(live, 'pick');
    const resting = this.quietTray(live, f, tray);
    this.responding = false;
    const dt = Math.min(LEGACY_MAX_DT, this.stepped / f.hz);
    this.stepped = 0;
    if (this.covered(live, 'dead')) return this.finishReport(dt);
    if (f.paused && dt === 0 && this.pausedTier === f.tier)
      return tray ? 'covered' : 'still';
    this.pausedTier = f.paused ? f.tier : undefined;
    const taps = retryWaiting(live) ? NO_TAPS : f.preview;
    const session = this.kit.session;
    if (!session) return;
    this.gravity.place(session.layout, live);
    session.update(live, f.renderTime, dt, taps, resting);
    // The perk tray hides the stage, but travel continues with this same cast.
    if (tray) return 'covered';
  }

  private finishReport(dt: number): 'retired' | 'covered' {
    const quiet = this.kit.session?.finishReport(dt);
    return quiet && !this.kit.audio.music.waiting ? 'retired' : 'covered';
  }

  /** Each transition gets at most one spare sheet. The opening pose already has its own binds. */
  private stagePictures(s: FuryState, { hz, preview }: FrameInfo) {
    if (s.phase === 'wave') return this.arrival(s, preview.length);
    if (s.phase === 'travel') return this.backdrop(s, hz);
    if (s.phase !== 'clear' && s.phase !== 'intro') return;
    const age = s.step - Math.round(s.since * hz);
    if (s.phase === 'clear')
      return offerVerdict(
        this.kit.art,
        this.render.uploads,
        age,
        this.stepped,
        hz,
      );
    if (age <= this.stepped || !this.stepped) return;
    const sheet = this.kit.art.introPicture();
    if (sheet) this.render.uploads.stageBackdrop(sheet);
  }

  /** After the dissolve, leave a tap’s preview and judged frame free, even for a silent POWER tap. */
  private arrival(s: FuryState, preview: number) {
    if (
      s.wave ||
      s.enemies.length ||
      !this.stepped ||
      this.responding ||
      preview
    )
      return;
    const tap = s.footwork?.at(-1)?.tick ?? -1;
    if (tap > s.step - this.stepped) return;
    const sheet = this.kit.art.introPicture(s.time);
    if (sheet) this.render.uploads.stageBackdrop(sheet, 'prop');
  }

  /** Give the sky the middle of the ride. Offer one small page
   * per slot before controls open, skipping any slot a stall crossed. */
  private backdrop(s: FuryState, hz: number) {
    this.weapons.arrive(this.render, s, s.stop + 1);
    const middle = Math.round(0.9 * hz);
    const age = Math.round((s.time - s.since) * hz) - middle;
    const stride = Math.round(hz / 15);
    if (age < 0 || age > hz * 0.75 || age % stride >= this.stepped) return;
    const { art } = this.kit;
    if (age < this.stepped) {
      const path = venuePainting(venueAt(s.route, s.stop + 1));
      this.boarded = art.ready(path) ? path : undefined;
      if (this.boarded) this.render.uploads.stageBackdrop(art.get(path));
      return;
    }
    if (!this.boarded) return;
    const sheet = art.ridePicture(this.boarded);
    this.boarded = sheet?.source.label;
    if (sheet) this.render.uploads.stageBackdrop(sheet);
  }

  layout(l: Layout): void {
    this.size = l;
    this.refresh();
    this.kit.session?.resize(l);
  }

  dispose(): void {
    this.kit.session?.dispose();
    this.kit.session = null;
  }

  /** A level starts at `s`: the music waits for the new time, and the views are built fresh. */
  private begin(s: FuryState): void {
    if (this.kit.session) {
      this.kit.session.dispose();
      // Restart can interrupt a crossfade before it retires the outgoing cast.
      if (!s.demolition) this.kit.art.keepTrip(s.route, s.stop);
      this.kit.art.stageDesktop();
    }
    this.stepped = 0;
    this.refresh();
    this.weapons.arrive(this.render, s, s.stop);
    this.kit.audio.music.restart();
    const { art, audio, physics, Session } = this.kit;
    const kit = {
      art,
      audio,
      physics,
      cues: this.cues,
      motion: this.motion,
      device: this.device,
      keyboard: this.kit.keyboard,
    };
    this.kit.session = new Session(this.render, this.size, kit, s);
  }
}
