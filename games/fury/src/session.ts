import { Container } from 'pixi.js';
import { random, type ViewportInfo } from '../../../packages/core/src/index';
import type { FuryAudio } from './audio/audio';
import { ponyCue } from './audio/cues';
import type { FuryCues } from './audio/player';
import type { CoatPainter } from './view/pony/coats';
import { visionAt, visionNumber } from './sim/gear/visions';
import { bossTrack } from './sim/chart/music';
import {
  bossAmmo,
  overtime,
  realmArt,
  plusOneAt,
  realmAt,
} from './sim/content/realms';
import { furyLevel } from './sim/sim';
import { rampage } from './sim/combat/slay';
import { STRIKE } from './sim/tuning';
import type { FuryEvent, FuryState } from './sim/types/types';
import { ambience, voiceAmbience } from './view/ambience';
import { Arena } from './view/arena/arena';
import type { FuryArt } from './view/art';
import { Banner } from './view/banner';
import { CastView } from './view/cast';
import { directCombat } from './view/director';
import { Acts } from './view/gear/acts';
import { Gizmos } from './view/gear/gizmos';
import { LOOT_ART } from './view/gear/loot';
import { Loadout } from './view/gear/loadout';
import { Gore } from './view/gore';
import { Hud } from './view/hud';
import { Pads } from './view/pads';
import { beatPhase, PonyView } from './view/pony-view';
import { Popups } from './view/popups';
import { Grade } from './view/shaders/grade';
import { Lens } from './view/shaders/lens';
import { Rupture } from './view/shaders/rupture';
import { toUnit, type Show } from './view/show';
import { announceLevel, directShow } from './view/showrunner';
import { SpecialShow } from './view/specials/special-show';
import { FuryStage, type StageHost } from './view/stage';
import { Stunts } from './view/stunts';
import { SuperShow } from './view/supers/super-show';
import { TapeView } from './view/tape';

/** The colour grade's number for the vision it rains gore in. */
const GORE_RAIN = visionNumber('rain');

/** What comes out of an organ when it meets the track. */
const RAIN_BLOOD = 0xc81e2e;

/** 0 when unhurt, 1 when the next hit kills. */
function dangerOf(s: FuryState) {
  const { hearts, maxHearts } = s.pony;
  return Math.min(1, (maxHearts - hearts) / Math.max(1, maxHearts - 1));
}

/** World units the lamp lights: less on the night after a sun has died. */
function lampReach(s: FuryState) {
  return s.stop > 0 && s.stop % s.route.length === 0 ? 235 : 340;
}

/** How far gone the picture is. In overtime it goes past all the way. */
function deliriumOf(s: FuryState) {
  const slide = Math.min(1, s.stop * 0.07 + s.tally.combo / 220);
  return overtime(s.route, s.stop) ? slide + 0.25 : slide;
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
  private readonly art: FuryArt;
  private readonly audio: FuryAudio;
  private readonly cues: FuryCues;
  /** Bakes the pony's coats on the page's renderer. */
  private readonly painter: CoatPainter;
  private readonly show: Show;
  private readonly specials: SpecialShow;
  /** The colour grade's number for the vision this level is seen through. */
  private vision = 0;
  private closed = false;
  /** Loads the level has started that have not settled yet, for `assetsIdle`. */
  private readonly pending = new Set<Promise<unknown>>();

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
      readonly cues: FuryCues;
    },
    s: FuryState,
  ) {
    this.stage = new FuryStage(host, size);
    this.art = kit.art;
    this.audio = kit.audio;
    this.cues = kit.cues;
    this.painter = host;
    for (const path of LOOT_ART) this.track(this.art.load(path));
    this.show = this.build(s);
    this.specials = new SpecialShow(this.stage, this.art);
    voiceAmbience(this.show);
    this.enterRealm(s, true);
    announceLevel(this.show, s, s.stop > 0);
  }

  /** How the world maps onto the canvas now. */
  get layout() {
    return this.stage.layout;
  }

  /** Lays the views out anew on a `width` × `height` CSS px canvas. */
  resize(view: ViewportInfo) {
    this.stage.resize(view);
  }

  private build(s: FuryState): Show {
    const { stage, art, cues } = this;
    const roll = random(s.seed + 77);
    const pads = new Pads(art, roll);
    const pony = new PonyView(art, this.painter);
    const hud = new Hud();
    const tape = new TapeView();
    const stunts = new Stunts(art.common('sprites/straightLeg'));
    stage.fx.addChild(stunts.view);
    const banner = new Banner();
    const labels = new Container();
    const popups = new Popups(labels);
    const shadows = stage.floor;
    const gore = new Gore(stage.fx, stage.floor, art, stage.renderer, roll);
    stage.floor.addChild(pony.shadow, pads.marks);
    const cast = new CastView(stage.actors, shadows, art);
    const arena = new Arena(stage, art, stage.renderer, roll);
    const lens = new Lens();
    const grade = new Grade();
    const rupture = new Rupture();
    stage.scene.filters = [grade.filter, rupture.filter];
    stage.scene.filterArea = stage.renderer.screen;
    gore.onSmack = (x, y, blood) => {
      const at = toUnit(stage.layout, x, y);
      const fit = Math.min(1, (stage.layout.width / stage.layout.height) * 1.3);
      const out = (at.x < 0.5 ? -1 : 1) * (0.16 + roll() * 0.2);
      const sx = Math.max(0.06, Math.min(0.94, at.x + out));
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
    pony.view.zIndex = 7;
    stage.actors.addChild(pony.view);
    stage.screen.addChildAt(pads.view, 0);
    stage.screen.addChild(lens.view, tape.view, labels, hud.view, banner.view);
    const theatre = {
      stage,
      arena,
      art,
      gore,
      grade,
      lens,
      rupture,
      cues,
      roll,
    };
    const supers = new SuperShow(theatre);
    const gizmos = new Gizmos(theatre);
    const loadout = new Loadout(art);
    const extras = new Acts(stage.fx);
    stage.fx.addChild(gizmos.view);
    stage.screen.addChildAt(loadout.view, stage.screen.getChildIndex(hud.view));
    return {
      ...theatre,
      music: this.audio.music,
      supers,
      stunts,
      tape,
      gizmos,
      loadout,
      extras,
      cast,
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

  /** Settles once every load the level has started has finished. */
  async assetsIdle() {
    while (this.pending.size > 0) await Promise.allSettled(this.pending);
  }

  /** Remembers a load until it settles. A failure still surfaces as before. */
  private track(work: Promise<unknown>) {
    this.pending.add(work);
    const settle = () => this.pending.delete(work);
    void work.then(settle, (error: unknown) => {
      settle();
      throw error;
    });
  }

  private enterRealm(s: FuryState, instant: boolean) {
    const show = this.show;
    const { route, stop } = s;
    const realm = realmAt(route, stop);
    const next = realmAt(route, stop + 1);
    const dark = s.muts.includes('dark');
    this.vision = visionNumber(visionAt(s.seed, stop, dark));
    const backdrop = this.art.prepareRealm(realm).then(() => {
      if (this.closed) return;
      this.stage.setBackdrop(this.art.get(realmArt(realm.id)), instant);
      show.arena.setRealm(realm.id);
      show.arena.plague.active = s.muts.includes('plague');
      show.arena.rain.active = this.vision === GORE_RAIN;
      show.arena.doom.stop = stop;
      this.track(this.art.prepareRealm(next));
    });
    this.track(backdrop);
    const guest = plusOneAt(route, stop);
    if (guest)
      this.track(this.art.prepareActors([guest.actor, bossAmmo(guest.actor)]));
    const tracks = [realm.music, bossTrack(stop), next.music];
    this.audio.pin(tracks);
    this.track(this.audio.load(tracks));
    show.gore.wipe();
    show.lens.clear();
    show.cast.clear();
    show.supers.clear();
    show.stunts.clear();
    show.gizmos.clear();
    show.extras.clear();
    show.arena.doom.down = false;
    show.gore.gravity = s.muts.includes('moon') ? 0.32 : 1;
    show.pony.vanish(false);
    show.pony.cool = this.vision === GORE_RAIN;
  }

  /** Stages one event the sim raised, with `s` as it stands after the tick. */
  handle(s: FuryState, ev: FuryEvent) {
    const show = this.show;
    directCombat(show, s, ev);
    directShow(show, s, ev);
    if (ev.type === 'reroll')
      this.cues.play(ev.paid ? 'reroll-paid' : 'reroll-broke');
    if (ev.type === 'phase' && ev.phase === 'intro') this.enterRealm(s, false);
  }

  private coach(show: Show, s: FuryState) {
    const busy = rampage(s) || s.meter.armed;
    if (!s.tutorial || furyLevel(s) > 0 || s.phase !== 'wave' || busy) {
      show.banner.prompt(null);
      return;
    }
    const waiting = s.enemies.find((e) => e.wait && e.d <= STRIKE + 4);
    if (waiting)
      show.banner.prompt(
        waiting.side === -1 ? '\u25C0 TAP LEFT' : 'TAP RIGHT \u25B6',
      );
    else if (s.enemies.some((e) => !e.wait))
      show.banner.prompt('KICK THEM ON\nTHE GLOWING SPOT');
    else show.banner.prompt(null);
  }

  /**
   * Moves every view on by `dt` seconds (0 while paused) and places the
   * world, the attackers where they stand at `renderTime` (the frame's
   * FrameInfo.renderTime, up to a step past the sim's time), so they move on
   * every display frame, not only on those that step.
   */
  update(s: FuryState, renderTime: number, dt: number) {
    const show = this.show;
    const layout = this.stage.layout;
    this.coach(show, s);
    ambience(show, s);
    show.gore.slide(show.arena.speed * dt);
    show.arena.update(s.time, dt, layout, beatPhase(s, s.time));
    show.cast.update(s, renderTime, dt);
    show.pony.update(s, s.time, dt, layout.zoom);
    this.specials.update(show, s, renderTime);
    for (const event of show.pony.heard) {
      const cue = ponyCue(event.name);
      if (cue !== null) show.cues.play(cue);
    }
    show.stunts.update(dt);
    show.tape.update(s, layout, dt);
    show.gizmos.update(s, dt);
    show.extras.update(dt);
    show.loadout.update(s, layout, dt);
    show.gore.sky = layout.ground / layout.zoom;
    show.gore.update(dt);
    show.popups.wide = layout.width;
    show.popups.update(dt);
    show.hud.update(s, layout, dt);
    show.pads.update(s, layout, s.time, dt);
    show.banner.update(layout, dt);
    show.lens.update(dt, layout.width, layout.height, layout.play);
    show.supers.update(dt);
    show.rupture.update(dt);
    show.grade.set({
      fury: rampage(s),
      danger: dangerOf(s),
      madness: deliriumOf(s),
      dark: s.muts.includes('dark'),
      vision: this.vision,
      lamp: {
        y: (layout.ground - 60 * layout.zoom) / layout.height,
        reach: (lampReach(s) * layout.zoom) / layout.height,
      },
      lane: {
        top: layout.lane / layout.height,
        bottom: (layout.ground + 26 * layout.zoom) / layout.height,
      },
    });
    show.grade.update(dt, s.time, layout.width, layout.height);
    this.stage.frame(dt, show.arena);
  }

  /** Frees the views and their layers; the renderer, the art and the sounds stay. */
  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.show.supers.clear();
    this.show.gore.dispose();
    this.show.arena.dispose();
    this.stage.dispose();
  }
}
