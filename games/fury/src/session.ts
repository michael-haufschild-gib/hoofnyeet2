import { venueAt } from './sim/content/venues';
import {
  type CapsPort,
  type DeviceClass,
  type Json,
  random,
  type ViewportInfo,
} from '../../../packages/core/src/index';
import { ponyCue } from './audio/cues';
import type { FuryCues } from './audio/player';
import type { CoatPainter } from './view/pony/coats';
import { FuryLoads, type FurySupplies } from './loads';
import { realmAt } from './sim/content/realms';
import { acceptsTap } from './sim/combat/kick';
import { rampage } from './sim/combat/slay';
import type { FuryEvent, FuryState, Side } from './sim/types/types';
import { ambience, voiceAmbience } from './view/ambience';
import { Arena } from './view/arena/arena';
import { ScrapStage } from './view/demolition/stage';
import { FrontRow } from './view/arena/stands/front-row';
import { Harvest } from './view/farm/harvest';
import { FeverWard } from './view/ward/clinic';
import { Banner } from './view/banner';
import { MeatPress } from './view/headliners/press';
import { CastView } from './view/cast';
import { directCombat } from './view/director';
import { Acts } from './view/gear/acts';
import { Gizmos } from './view/gear/gizmos';
import { Loadout } from './view/gear/loadout';
import { Halftime } from './view/halftime/halftime';
import { Gore } from './view/gore';
import { Hud } from './view/hud';
import { Pads } from './view/pads';
import { previewPad } from './view/controls/power-pad';
import { beatPhase, PonyView } from './view/pony-view';
import { Popups } from './view/popups';
import { DriveWakes } from './view/riders/wakes';
import { CombatInk } from './view/fx/combat-ink';
import { Lens } from './view/shaders/lens';
import { Rupture } from './view/shaders/rupture';
import { dangerOf, resetLineup, wireSpatter, type Show } from './view/show';
import { announceLevel, directShow } from './view/showrunner';
import { LiveFootwork } from './view/footwork/live';
import { SpecialShow } from './view/specials/special-show';
import { Stampede } from './view/stampede/stampede';
import { curtainDelta, FuryStage, type StageHost } from './view/stage';
import { Stunts } from './view/stunts';
import { SuperShow } from './view/supers/super-show';
import { TapeView } from './view/tape';

/**
 * One level on screen: Fury's views on the page's renderer, told the events
 * of each tick and moved on once a frame by the time the frame stepped, as
 * they were before the host's presenters, with the attackers drawn at the
 * frame's render time; games/fury/src/view/scene.ts adapts it into one. The
 * sim is the host's: nothing here writes it.
 */
export class FurySession {
  private readonly stage: FuryStage;
  private readonly loads: FuryLoads;
  /** The page's render host: bakes the pony's coats, and keeps the gore's and the track's render targets. */
  private readonly painter: CoatPainter & Pick<StageHost, 'quality'>;
  private readonly show: Show;
  private readonly specials: SpecialShow;
  private readonly footwork: LiveFootwork;
  private readonly wakes: DriveWakes;
  private readonly stampede: Stampede;
  private harvest: Harvest | null = null;
  private ward: FeverWard | null = null;
  private demolition: ScrapStage | null = null;
  private closed = false;
  /**
   * The views of the level `s` starts, on `host`'s renderer laid out on a
   * `width` × `height` CSS px canvas. The level's world, the common art,
   * the sounds and the display font are loaded already
   * (games/fury/src/view/context.ts#prepareFury); `kit.cues` sounds what
   * the views stage.
   */
  constructor(
    host: StageHost & CoatPainter,
    size: ViewportInfo,
    kit: FurySupplies & {
      readonly device?: DeviceClass;
      readonly motion?: CapsPort['motion'];
      readonly cues: FuryCues;
    },
    s: FuryState,
  ) {
    this.stage = new FuryStage(host, size, kit.art, kit.device, s.stop);
    // Retry or Quit must also remove a stage that never reached the presenter.
    const cancelCleanup = host
      .scope('level')
      .onDispose(() => this.stage.dispose());
    this.loads = new FuryLoads(kit.art, kit.audio);
    this.painter = host;
    this.show = this.build(s, host, kit.cues);
    this.show.banner.keyboard = kit.keyboard;
    this.show.pony.motion = kit.motion ?? 'full';
    this.show.cast.motion = this.show.pony.motion;
    this.show.gore.prepare(kit.physics);
    this.specials = new SpecialShow(this.stage, kit.art);
    this.footwork = new LiveFootwork(this.stage, kit.art, kit.audio);
    this.show.banner.performance = this.footwork;
    this.stampede = new Stampede(this.show);
    this.wakes = new DriveWakes(this.stage.world, kit.art);
    voiceAmbience(this.show);
    this.enterRealm(s, true);
    if (!s.demolition) announceLevel(this.show, s, s.stop > 0);
    cancelCleanup();
  }

  /** How the world maps onto the canvas now. */
  get layout() {
    return this.stage.layout;
  }

  /** Lays the views out anew on a `width` × `height` CSS px canvas. */
  resize(view: ViewportInfo) {
    this.stage.resize(view);
  }

  private build(s: FuryState, host: StageHost, cues: FuryCues): Show {
    const { stage } = this;
    const { art, audio } = this.loads;
    const roll = random(s.seed + 77);
    const pads = new Pads(art, roll);
    const pony = new PonyView(art, this.painter, stage);
    const hud = new Hud(art);
    const tape = new TapeView();
    const stunts = new Stunts(art.common('sprites/straightLeg'));
    stage.decor.addChild(stunts.view);
    const banner = new Banner();
    const { labels, screen, overhead } = stage;
    const popups = new Popups(labels, () => this.footwork.switchWing);
    const gore = new Gore(stage.fx, stage.floor, art, this.painter, roll);
    stage.floor.addChild(pony.shadow, pads.marks);
    const cast = new CastView(stage.actors, stage.floor, art, cues);
    const arena = new Arena(stage, art, this.painter, roll);
    const lens = host.scope('level').own(new Lens());
    const ink = host.scope('level').own(new CombatInk());
    // Session meshes join after the loader. Link both before the first blow.
    lens.prepare(host.renderer);
    ink.prepare(host.renderer);
    stage.fight.addChild(ink.view);
    const rupture = host.scope('level').own(new Rupture());
    stage.scene.filters = [rupture.filter];
    stage.actors.addChild(pony.view, gore.backspray, gore.heelSpray);
    screen.addChild(lens.view, lens.wiper.view, overhead, pads.view);
    screen.addChild(tape.view, labels, hud.view, banner.view);
    const theatre = {
      cast,
      stage,
      arena,
      art,
      gore,
      ink,
      lens,
      rupture,
      cues,
      roll,
    };
    wireSpatter(theatre);
    const supers = new SuperShow(theatre);
    const gizmos = new Gizmos(theatre, pony.outfit, cast);
    const loadout = new Loadout(art);
    stage.fx.addChild(gizmos.view);
    stage.screen.addChildAt(loadout.view, stage.screen.getChildIndex(hud.view));
    return {
      ...theatre,
      press: new MeatPress(),
      front: new FrontRow(stage, art, arena.crowd, cues, cast),
      halftime: new Halftime(stage, art, cues),
      music: audio.music,
      supers,
      stunts,
      tape,
      gizmos,
      loadout,
      extras: new Acts(stage.fx),
      machinery: new Acts(stage.decor),
      popups,
      hud,
      pads,
      banner,
      pony,
      kills: 0,
      chimed: 0,
      clanged: 0,
      bodies: -1,
    };
  }

  /** Settles once the level's background work has completed. */
  assetsIdle() {
    return this.loads.idle();
  }

  private enterRealm(s: FuryState, instant: boolean) {
    const show = this.show;
    this.footwork.stop();
    this.loads.enter();
    const venue = venueAt(s.route, s.stop);
    this.stage.scenery.show(venue, instant);
    this.harvest?.dispose();
    this.harvest = null;
    show.arena.setRealm(realmAt(s.route, s.stop).id, venue.level);
    this.ward?.dispose();
    this.ward =
      venue.level === 16 ? new FeverWard(show.art, show.arena.sign) : null;
    this.wakes.clear();
    this.stampede.clear();
    resetLineup(show, s, instant);
    if (venue.id === 'flume') show.cast.submerge(this.painter.quality);
  }

  /** Read a whole tick before dispatch. Both legs and SPECIAL can book the same frame. */
  handle(
    s: FuryState,
    events: readonly FuryEvent[],
    previousBest: number | null = null,
  ) {
    if (s.demolition) {
      const { art, pony, cues } = this.show;
      this.demolition ??= new ScrapStage(
        this.stage,
        art,
        pony,
        cues,
        s,
        previousBest,
      );
      return this.demolition.read(s, events);
    }
    if (this.demolition) {
      this.demolition.dispose();
      this.demolition = null;
    }
    if (s.duel) this.show.press.open(this.show, s);
    this.footwork.read(this.show.cast, s, events);
    this.stampede.read(this.show, s, events);
    this.show.halftime.read(s, events);
    this.show.front.read(s, events);
    if (events.length) this.harvest?.read(this.show, s, events);
    this.stage.scenery.live?.read(s, events);
    for (const ev of events) this.direct(s, ev, events);
  }

  private direct(s: FuryState, ev: FuryEvent, events: readonly FuryEvent[]) {
    const show = this.show;
    // A free swing during recovery can grade GOOD even when it caught nothing.
    if (ev.type === 'kick' && ev.d > 0)
      this.ward?.measure(ev, s.time, this.stage.world);
    this.specials.cue(show, ev, s.step);
    show.pony.outfit.cue(s, ev);
    if (ev.type === 'jackpot' || ev.type === 'flip') show.pony.celebrate(s, ev);
    directCombat(show, s, ev, events);
    directShow(show, s, ev);
    if (ev.type === 'reroll') {
      show.cues.play(ev.paid ? 'reroll-paid' : 'reroll-broke');
      if (ev.paid) this.loads.anticipate(s);
    }
    if (ev.type === 'phase') this.phase(s, ev.phase);
  }

  private phase(s: FuryState, phase: FuryState['phase']) {
    if (phase === 'pick') this.loads.anticipate(s);
    const show = this.show;
    if (phase === 'intro') this.enterRealm(s, false);
    if (phase === 'travel' && this.stage.scene.parent)
      show.art.keepTrip(s.route, s.stop + 1, {
        departing: this.stage.scene.parent,
      });
    if (phase === 'clear')
      this.stage.finishTrick(show.stunts.view, show.halftime.kittens);
  }

  /** Both keys can bottom out on the same frame. The newest one sets the turn. */
  private leanIntoPress(s: FuryState, taps: readonly Json[]) {
    let side: Side | null = null;
    if (!acceptsTap(s.phase)) return side;
    for (const tap of taps) {
      const button = previewPad(tap);
      if (button !== 'L' && button !== 'R') continue;
      side = button === 'L' ? -1 : 1;
      this.show.pads.press(side);
    }
    return side;
  }

  private bill(s: FuryState, beat: number) {
    const { layout, show } = this;
    const ribs = this.stampede.pocket(layout);
    show.banner.update(s, layout, beat, this.specials.atomic.onStage || !!ribs);
    return show.banner.room(s, ribs);
  }

  /**
   * Moves every view on by `dt` seconds (0 while paused) and places the
   * world, the attackers where they stand at `renderTime` (the frame's
   * FrameInfo.renderTime, up to a step past the sim's time), so they move on
   * every display frame, not only on those that step.
   */
  update(s: FuryState, renderTime: number, dt: number, taps: readonly Json[]) {
    const layout = this.stage.controls(s);
    const show = this.show;
    if (this.demolition) return this.demolition.draw(s, layout, dt, taps);
    show.ink.rehang(layout);
    ambience(show, s);
    show.gore.slide(show.arena.speed * dt);
    show.arena.update(s.time, dt, layout, beatPhase(s, s.time));
    show.cast.update(s, renderTime, dt, layout.span);
    show.stolen?.update(show, s, renderTime);
    this.wakes.update(s, renderTime, layout.span);
    const turn = this.leanIntoPress(s, taps);
    show.pony.update(s, s.time, dt, layout.zoom, turn);
    show.cast.dive?.breathe(show.pony);
    this.stampede.pose(show, s, renderTime);
    show.halftime.pose(renderTime);
    if (this.ward?.frame(show.pony.view, s, renderTime))
      show.cues.play('proc-valve');
    this.specials.update(show, s, renderTime, taps.length > 0);
    this.footwork.pose(s, renderTime);
    for (const event of show.pony.heard) {
      const cue = ponyCue(event.name);
      if (cue !== null) show.cues.play(cue);
    }
    const beat = curtainDelta(s, this.stage.closingAge, dt);
    show.stunts.update(dt, beat, s);
    show.tape.update(s, layout, dt);
    show.gizmos.update(s, dt);
    show.extras.update(beat);
    show.press.update(show, s, renderTime);
    show.machinery.update(beat);
    show.loadout.update(s, layout, dt);
    show.gore.update(dt, layout);
    const room = this.bill(s, beat);
    if (show.hud.update(s, layout, dt)) show.cues.play('both-barrels');
    show.pads.update(s, layout, show.cast, dt, taps);
    show.popups.update(dt, layout, room, show.supers.swallowed);
    show.lens.update(
      dt,
      layout,
      s.phase === 'wave' || s.phase === 'boss',
      this.painter.renderer.screen,
    );
    show.supers.update(dt, s);
    show.rupture.update(dt, layout);
    show.ink.update(dt, layout, rampage(s), dangerOf(s));
    const painting = this.stage.scenery.live;
    painting?.react(s, layout);
    painting?.rivals(
      s,
      show.cast.headliner,
      this.stage.world,
      show.arena.crowd,
    );
    if (this.stage.frame(beat, show.arena.scroll)) show.art.settleTrip(s);
    const mill = this.stage.scenery.live?.mill;
    if (mill) {
      this.harvest ??= new Harvest(show, mill);
      this.harvest.frame(show, renderTime);
    }
    // Supers and the mill can throw fresh spray after the physics step.
    show.gore.partSpray(
      show.pony.eye,
      s.meter.detonationTick === undefined ? undefined : show.pony.bodyY,
      show.pony.heelAt(-1, show.cast.impactClock),
      show.pony.heelAt(1, show.cast.impactClock),
    );
    show.gore.stains.flush();
  }

  /** A dropped frame can leave the soprano’s glass break queued behind the report. */
  finishReport(dt: number) {
    this.show.extras.update(dt);
  }

  /** Frees the views and their layers; the renderer, the art and the sounds stay. */
  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.demolition?.dispose();
    this.footwork.dispose();
    this.loads.dispose();
    this.harvest?.dispose();
    this.ward?.dispose();
    this.show.supers.clear();
    this.show.halftime.clear();
    this.show.front.clear();
    this.show.press.clear();
    this.show.gore.dispose();
    this.show.arena.dispose();
    this.stage.dispose();
  }
}
