import { venueAt } from './sim/content/venues';
import {
  type Json,
  random,
  type ViewportInfo,
} from '../../../packages/core/src/index';
import type { PhysicsLoader } from '../../../packages/physics/src/index';
import type { FuryAudio } from './audio/audio';
import { ponyCue } from './audio/cues';
import type { FuryCues } from './audio/player';
import type { CoatPainter } from './view/pony/coats';
import { gibletsAt } from './content/ringside';
import { FuryLoads } from './loads';
import { realmAt } from './sim/content/realms';
import { acceptsTap } from './sim/combat/kick';
import { rampage } from './sim/combat/slay';
import type { FuryEvent, FuryState, Side } from './sim/types/types';
import { ambience, voiceAmbience } from './view/ambience';
import { Arena } from './view/arena/arena';
import { FrontRow } from './view/arena/stands/front-row';
import { Harvest } from './view/farm/harvest';
import { FeverWard } from './view/ward/clinic';
import type { FuryArt } from './view/art';
import { Banner } from './view/banner';
import { CastView } from './view/cast';
import { directCombat } from './view/director';
import { Acts } from './view/gear/acts';
import { Gizmos } from './view/gear/gizmos';
import { Loadout } from './view/gear/loadout';
import { Halftime } from './view/halftime/halftime';
import { Gore } from './view/gore';
import { Hud } from './view/hud';
import { Pads } from './view/pads';
import { beatPhase, PonyView } from './view/pony-view';
import { Popups } from './view/popups';
import { DriveWakes } from './view/riders/wakes';
import { CombatInk } from './view/fx/combat-ink';
import { Lens } from './view/shaders/lens';
import { Rupture } from './view/shaders/rupture';
import { toUnit, type Show } from './view/show';
import { announceLevel, directShow } from './view/showrunner';
import { SpecialShow } from './view/specials/special-show';
import { Stampede } from './view/stampede/stampede';
import { curtainDelta, FuryStage, type StageHost } from './view/stage';
import { Stunts } from './view/stunts';
import { SuperShow } from './view/supers/super-show';
import { TapeView } from './view/tape';

/** What comes out of an organ when it meets the track. */
const RAIN_BLOOD = 0xc81e2e;

/** 0 when unhurt, 1 when the next hit kills. */
function dangerOf(s: FuryState) {
  const { hearts, maxHearts } = s.pony;
  return Math.min(1, (maxHearts - hearts) / Math.max(1, maxHearts - 1));
}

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
  private readonly cues: FuryCues;
  /** The page's render host: bakes the pony's coats, and keeps the gore's and the track's render targets. */
  private readonly painter: CoatPainter;
  private readonly show: Show;
  private readonly specials: SpecialShow;
  private readonly wakes: DriveWakes;
  private readonly stampede: Stampede;
  private harvest: Harvest | null = null;
  private ward: FeverWard | null = null;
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
    kit: {
      readonly art: FuryArt;
      readonly audio: FuryAudio;
      readonly physics: PhysicsLoader;
      readonly cues: FuryCues;
    },
    s: FuryState,
  ) {
    this.stage = new FuryStage(host, size, kit.art);
    // Retry or Quit must also remove a stage that never reached the presenter.
    const cancelCleanup = host
      .scope('level')
      .onDispose(() => this.stage.dispose());
    this.loads = new FuryLoads(kit.art, kit.audio);
    this.cues = kit.cues;
    this.painter = host;
    this.show = this.build(s, host);
    this.show.gore.prepare(kit.physics);
    this.specials = new SpecialShow(this.stage, kit.art);
    this.stampede = new Stampede(this.show);
    this.wakes = new DriveWakes(this.stage.world);
    voiceAmbience(this.show);
    this.enterRealm(s, true);
    announceLevel(this.show, s, s.stop > 0);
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

  private build(s: FuryState, host: StageHost): Show {
    const { stage, cues } = this;
    const { art, audio } = this.loads;
    const roll = random(s.seed + 77);
    const pads = new Pads(art, roll);
    const pony = new PonyView(art, this.painter, stage.world);
    const hud = new Hud(art);
    const tape = new TapeView();
    const stunts = new Stunts(art.common('sprites/straightLeg'));
    stage.decor.addChild(stunts.view);
    const banner = new Banner();
    const { labels, screen, overhead } = stage;
    const popups = new Popups(labels);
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
    gore.onSmack = (x, y, blood) => {
      const at = toUnit(stage.layout, x, y);
      const fit = Math.min(1, (stage.layout.width / stage.layout.height) * 1.3);
      const out = (at.x < 0.5 ? -1 : 1) * (0.16 + roll() * 0.2);
      // A body arriving near the rim still needs room for the outward spray.
      const launch = Math.max(0.38, Math.min(0.62, at.x));
      const sx = Math.max(0.06, Math.min(0.94, launch + out));
      const size = (0.075 + roll() * 0.05) * fit;
      const lane = stage.layout.lane / stage.layout.height;
      const room = Math.max(0.04, lane - size * 1.2 - 0.1);
      lens.splat(sx, 0.1 + roll() * room, size, blood);
      cues.play('smack', roll());
      stage.shake(0.25);
    };
    arena.onSplat = (x) => {
      gore.stain(x, 6 + roll() * 20, RAIN_BLOOD, 0.45);
      gore.spray(x, -6, RAIN_BLOOD, 3, 0, 0.32);
    };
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
    const supers = new SuperShow(theatre);
    const gizmos = new Gizmos(theatre, pony.outfit, cast);
    const loadout = new Loadout(art);
    const extras = new Acts(stage.fx);
    stage.fx.addChild(gizmos.view);
    stage.screen.addChildAt(loadout.view, stage.screen.getChildIndex(hud.view));
    return {
      ...theatre,
      front: new FrontRow(stage, art, arena.crowd, cues, cast),
      halftime: new Halftime(stage, art, cues),
      music: audio.music,
      supers,
      stunts,
      tape,
      gizmos,
      loadout,
      extras,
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
    this.loads.enter();
    const { route, stop } = s;
    const realm = realmAt(route, stop);
    const venue = venueAt(route, stop);
    const rain = gibletsAt(stop);
    this.stage.scenery.show(venue, instant);
    this.harvest?.dispose();
    this.harvest = null;
    show.arena.setRealm(realm.id, venue.level);
    this.ward?.dispose();
    this.ward =
      venue.level === 16 ? new FeverWard(show.art, show.arena.sign) : null;
    show.front.arrive(s);
    show.arena.plague.active = s.muts.includes('plague');
    show.arena.rain.active = rain;
    show.arena.doom.stop = stop;
    show.gore.wipe();
    show.lens.clear();
    show.cast.clear();
    show.halftime.clear();
    this.wakes.clear();
    this.stampede.clear();
    show.supers.clear();
    show.stunts.clear();
    show.gizmos.clear();
    show.extras.clear();
    show.machinery.clear();
    if (!instant) show.art.keepTrip(route, stop, 'crossfade');
    show.arena.doom.down = false;
    show.gore.gravity = s.muts.includes('moon') ? 0.32 : 1;
    show.pony.vanish(false);
    show.pony.cool = rain;
  }

  /** Read a whole tick before dispatch. Both legs and SPECIAL can book the same frame. */
  handle(s: FuryState, events: readonly FuryEvent[]) {
    if (events.length) this.stampede.read(this.show, s, events);
    this.show.halftime.read(s, events);
    this.show.front.read(s, events);
    if (events.length) this.harvest?.read(this.show, s, events);
    for (const ev of events) this.direct(s, ev);
  }

  private direct(s: FuryState, ev: FuryEvent) {
    const show = this.show;
    // A free swing during recovery can grade GOOD even when it caught nothing.
    if (ev.type === 'kick' && ev.d > 0) {
      this.stage.scenery.live?.kick(ev.side);
      this.ward?.measure(ev, s.time, this.stage.world);
    }
    this.specials.cue(show, ev, s.step);
    show.pony.outfit.cue(s, ev);
    if (ev.type === 'jackpot' || ev.type === 'flip') show.pony.celebrate(s, ev);
    directCombat(show, s, ev);
    directShow(show, s, ev);
    if (ev.type === 'reroll') {
      this.cues.play(ev.paid ? 'reroll-paid' : 'reroll-broke');
      if (ev.paid) this.loads.anticipate(s);
    }
    if (ev.type === 'phase') this.phase(s, ev.phase);
  }

  private phase(s: FuryState, phase: FuryState['phase']) {
    if (phase === 'pick') this.loads.anticipate(s);
    const show = this.show;
    if (phase === 'intro') this.enterRealm(s, false);
    if (phase === 'clear')
      this.stage.finishTrick(show.stunts.view, show.halftime.kittens);
  }

  /** Both keys can bottom out on the same frame. The newest one sets the turn. */
  private leanIntoPress(s: FuryState, taps: readonly Json[]) {
    let side: Side | null = null;
    if (!acceptsTap(s.phase)) return side;
    for (const tap of taps) {
      if (tap !== 'L' && tap !== 'R') continue;
      side = tap === 'L' ? -1 : 1;
      this.show.pads.press(side);
    }
    return side;
  }

  /**
   * Moves every view on by `dt` seconds (0 while paused) and places the
   * world, the attackers where they stand at `renderTime` (the frame's
   * FrameInfo.renderTime, up to a step past the sim's time), so they move on
   * every display frame, not only on those that step.
   */
  update(s: FuryState, renderTime: number, dt: number, taps: readonly Json[]) {
    const show = this.show;
    const layout = this.stage.layout;
    ambience(show, s);
    show.gore.slide(show.arena.speed * dt);
    show.arena.update(s.time, dt, layout, beatPhase(s, s.time));
    show.cast.update(s, renderTime, dt, layout.span);
    this.wakes.update(s, renderTime, layout.span);
    const turn = taps.length > 0 ? this.leanIntoPress(s, taps) : null;
    show.pony.update(s, s.time, dt, layout.zoom, turn);
    this.stampede.pose(show, s, renderTime);
    show.halftime.pose(renderTime);
    if (this.ward?.frame(show.pony.view, s, renderTime))
      show.cues.play('proc-valve');
    this.specials.update(show, s, renderTime, taps.length > 0);
    for (const event of show.pony.heard) {
      const cue = ponyCue(event.name);
      if (cue !== null) show.cues.play(cue);
    }
    const beat = curtainDelta(s, this.stage.closingAge, dt);
    show.stunts.update(dt, beat, s);
    show.tape.update(s, layout, dt);
    show.gizmos.update(s, dt);
    show.extras.update(beat);
    show.machinery.update(beat);
    show.loadout.update(s, layout, dt);
    show.gore.update(dt, layout);
    show.banner.update(s, layout, beat, this.specials.atomic.onStage);
    if (show.hud.update(s, layout, dt)) show.cues.play('both-barrels');
    show.pads.update(s, layout, show.cast, dt, taps);
    show.popups.update(dt, layout, show.banner.room(s), show.supers.swallowed);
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
    painting?.react(s);
    painting?.rivals(
      s,
      show.cast.headliner,
      this.stage.world,
      show.arena.crowd,
    );
    if (this.stage.frame(beat, show.arena.scroll))
      show.art.keepTrip(s.route, s.stop);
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

  /** Frees the views and their layers; the renderer, the art and the sounds stay. */
  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.loads.dispose();
    this.harvest?.dispose();
    this.ward?.dispose();
    this.show.supers.clear();
    this.show.halftime.clear();
    this.show.front.clear();
    this.show.gore.dispose();
    this.show.arena.dispose();
    this.stage.dispose();
  }
}
