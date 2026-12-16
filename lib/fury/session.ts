import { Container } from 'pixi.js';
import { random } from '../game/content';
import { FURY_SOUNDS, type FurySound } from './audio/sound';
import { visionAt, visionNumber } from './gear/visions';
import { bossTrack, TRACKS, type TrackId } from './music';
import { overtime, realmArt, plusOneAt, realmAt, REALMS } from './realms';
import {
  choosePerk,
  createFury,
  furyLevel,
  rerollPerks,
  stepFury,
  tapFury,
} from './sim';
import { furious } from './slay';
import type { FuryOptions } from './fresh';
import { STEP, STRIKE } from './tuning';
import type { FuryEvent, FuryState, Phase, Side } from './types';
import { ambience, voiceAmbience } from './view/ambience';
import { Arena } from './view/arena/arena';
import { FuryArt } from './view/art';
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
import { FuryStage } from './view/stage';
import { Stunts } from './view/stunts';
import { SuperShow } from './view/supers/super-show';
import { TapeView } from './view/tape';

/** The colour grade's number for the vision it rains gore in. */
const GORE_RAIN = visionNumber('rain');

/** What comes out of an organ when it meets the track. */
const RAIN_BLOOD = 0xc81e2e;

function isTrack(key: string): key is TrackId {
  return key in TRACKS;
}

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
 * One run on screen: the simulation, its renderer and the loop that keeps the
 * two in step with the audio clock. The page owns the sound and passes it in.
 */
export class FurySession {
  readonly state: FuryState;
  private readonly stage = new FuryStage();
  private readonly art = new FuryArt();
  private readonly sound: FurySound;
  private show: Show | null = null;
  /** The colour grade's number for the vision this level is seen through. */
  private vision = 0;
  private paused = false;
  private closed = false;
  /** Where simulation time comes from: the audio clock, unless `drive` swapped it. */
  private clock = () => this.sound.now();
  /** Loads the run has started that have not settled yet, for `assetsIdle`. */
  private readonly pending = new Set<Promise<unknown>>();
  /** Called when the run reaches a phase the page has to react to. */
  onPhase: (phase: Phase) => void = () => {};

  constructor(sound: FurySound, options: FuryOptions) {
    this.sound = sound;
    this.state = createFury(options);
  }

  /** Builds the stage inside `host` and loads the first world. */
  async mount(host: HTMLElement) {
    const realm = realmAt(this.state.route, this.state.stop);
    await Promise.all([
      this.stage.init(host),
      this.art.prepareCommon(),
      this.art.prepareRealm(realm),
      this.sound.load([...FURY_SOUNDS, realm.music]),
      document.fonts.load('40px "Lilita One"'),
    ]);
    if (this.closed) return;
    for (const path of LOOT_ART) this.track(this.art.load(path));
    this.show = this.build();
    voiceAmbience(this.show);
    this.enterRealm(true);
    announceLevel(this.show, this.state, this.state.stop > 0);
  }

  private build(): Show {
    const { stage, art, sound } = this;
    const roll = random(this.state.seed + 77);
    const pads = new Pads(art.common('carnage/splat'), roll);
    const pony = new PonyView(art);
    const hud = new Hud();
    const tape = new TapeView();
    const stunts = new Stunts(art.common('sprites/straightLeg'));
    stage.fx.addChild(stunts.view);
    const banner = new Banner();
    const labels = new Container();
    const popups = new Popups(labels);
    const shadows = stage.floor;
    const gore = new Gore(stage.fx, stage.floor, art, stage.app.renderer, roll);
    stage.floor.addChild(pads.marks);
    const cast = new CastView(stage.actors, shadows, art);
    const arena = new Arena(stage, art, stage.app.renderer, roll);
    const lens = new Lens();
    const grade = new Grade();
    const rupture = new Rupture();
    stage.scene.filters = [grade.filter, rupture.filter];
    stage.scene.filterArea = stage.app.screen;
    gore.onSmack = (x, y, blood) => {
      const at = toUnit(stage.layout, x, y);
      const fit = Math.min(1, (stage.layout.width / stage.layout.height) * 1.3);
      const out = (at.x < 0.5 ? -1 : 1) * (0.16 + roll() * 0.2);
      const sx = Math.max(0.06, Math.min(0.94, at.x + out));
      const size = (0.075 + roll() * 0.05) * fit;
      const lane = stage.layout.lane / stage.layout.height;
      const room = Math.max(0.04, lane - size * 1.2 - 0.1);
      lens.splat(sx, 0.1 + roll() * room, size, blood);
      sound.play('splat', 0.9, 0.7 + roll() * 0.2, 2);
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
      sound,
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

  /** Starts the clock and the frame loop. Call from a tap so audio can play. */
  start() {
    this.sound.startClock();
    this.stage.app.ticker.add(this.tick);
  }

  /**
   * Test seam, after `mount`: unhooks the run from the ticker and the audio
   * clock. From then on it moves only when `frame` is called, up to the time
   * `clock` returns; the renderer keeps drawing whatever is there.
   */
  drive(clock: () => number) {
    this.clock = clock;
    this.stage.app.ticker.remove(this.tick);
  }

  /** Test seam: undoes `drive` and calls `start`, which zeroes the audio clock. */
  undrive() {
    this.clock = () => this.sound.now();
    this.start();
  }

  /** Tooling seam: fetches every world's art, every sound and every track. */
  async preloadAll() {
    const tracks = Object.keys(TRACKS).filter(isTrack);
    await Promise.all([
      ...REALMS.map((realm) => this.art.prepareRealm(realm)),
      this.art.prepareActors(['sun']),
      this.sound.load([...FURY_SOUNDS, ...tracks]),
    ]);
  }

  /** Test seam: settles once every load the run has started has finished. */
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

  /** Delivers a tap on one side. */
  tap(side: Side) {
    if (!this.paused) tapFury(this.state, side);
  }

  /** Takes one of the offered perks. */
  pick(index: number) {
    choosePerk(this.state, index);
  }

  /** Pays for another draw of perks. True when the run could afford it. */
  reroll() {
    const paid = rerollPerks(this.state);
    this.sound.play(paid ? 'coin' : 'rebound', 0.8, paid ? 0.8 : 1.4, 2);
    return paid;
  }

  /** Freezes or resumes the run, music included. */
  setPaused(paused: boolean) {
    this.paused = paused;
    void (paused ? this.sound.pause() : this.sound.resume());
  }

  private enterRealm(instant: boolean) {
    const show = this.show;
    if (!show) return;
    const { route, stop } = this.state;
    const realm = realmAt(route, stop);
    const next = realmAt(route, stop + 1);
    const dark = this.state.muts.includes('dark');
    this.vision = visionNumber(visionAt(this.state.seed, stop, dark));
    const backdrop = this.art.prepareRealm(realm).then(() => {
      if (this.closed) return;
      this.stage.setBackdrop(this.art.get(realmArt(realm.id)), instant);
      show.arena.setRealm(realm.id);
      show.arena.plague.active = this.state.muts.includes('plague');
      show.arena.rain.active = this.vision === GORE_RAIN;
      show.arena.doom.stop = stop;
      this.track(this.art.prepareRealm(next));
    });
    this.track(backdrop);
    const guest = plusOneAt(route, stop);
    if (guest) this.track(this.art.prepareActors([guest.actor]));
    this.track(this.sound.load([realm.music, bossTrack(stop), next.music]));
    show.gore.wipe();
    show.lens.clear();
    show.cast.clear();
    show.supers.clear();
    show.stunts.clear();
    show.gizmos.clear();
    show.extras.clear();
    show.arena.doom.down = false;
    show.gore.gravity = this.state.muts.includes('moon') ? 0.32 : 1;
    show.pony.vanish(false);
    show.pony.cool = this.vision === GORE_RAIN;
  }

  private handle(show: Show, ev: FuryEvent) {
    directCombat(show, this.state, ev);
    directShow(show, this.state, ev);
    if (ev.type !== 'phase') return;
    if (ev.phase === 'intro') this.enterRealm(false);
    this.onPhase(ev.phase);
  }

  private coach(show: Show) {
    const s = this.state;
    const busy = furious(s) || s.fury.armed;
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

  private readonly tick = () =>
    this.frame(this.stage.app.ticker.deltaMS / 1000);

  /**
   * One frame: steps the run up to the clock, calling `beforeStep` ahead of
   * each step, then moves every view on by `elapsed` seconds (at most 0.05).
   * The ticker calls it; a test seam calls it after `drive`.
   */
  frame(elapsed: number, beforeStep?: (s: FuryState) => void) {
    const show = this.show;
    if (!show || this.closed) return;
    const s = this.state;
    const now = this.clock();
    for (let guard = 0; s.time + STEP <= now && guard < 600; guard += 1) {
      beforeStep?.(s);
      stepFury(s);
      for (const ev of s.events) this.handle(show, ev);
      s.events.length = 0;
    }
    const dt = this.paused ? 0 : Math.min(0.05, elapsed);
    const layout = this.stage.layout;
    this.coach(show);
    ambience(show, s);
    show.gore.slide(show.arena.speed * dt);
    show.arena.update(s.time, dt, layout, beatPhase(s, s.time));
    show.cast.update(s, s.time, dt);
    show.pony.update(s, s.time, dt, layout.zoom);
    show.stunts.update(dt);
    show.tape.update(s, layout, s.time, dt);
    show.gizmos.update(s, dt);
    show.extras.update(dt);
    show.loadout.update(s, layout, dt);
    show.gore.sky = layout.ground / layout.zoom;
    show.gore.update(dt);
    show.popups.wide = layout.width;
    show.popups.update(dt);
    show.hud.update(s, layout, s.time, dt);
    show.pads.update(s, layout, s.time, dt);
    show.banner.update(layout, s.time, dt);
    show.lens.update(dt, layout.width, layout.height, layout.play);
    show.supers.update(dt);
    show.rupture.update(dt);
    show.grade.set({
      fury: furious(s),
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
    this.stage.frame(dt);
  }

  /** Stops the loop and frees the renderer and its pictures. */
  dispose() {
    if (this.closed) return;
    this.closed = true;
    if (this.show) {
      this.stage.app.ticker.remove(this.tick);
      this.show.supers.clear();
      this.show.gore.dispose();
      this.show.arena.dispose();
    }
    this.stage.dispose();
    this.art.dispose();
  }
}
