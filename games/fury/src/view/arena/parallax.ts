/**
 * Fury's scenery behind the fight, far to near: the world's painting, clouds
 * drifting over its sky, a flock crossing it (or dust, steam or bubbles
 * drifting through it) and a haze over its horizon.
 * While the pony travels each layer follows the track by its share of the
 * roll (DEPTH), so the far painting creeps and the haze streams past behind
 * the crowd. In play only the clouds and the flock move, on the frame's time
 * and never on the beat, and nothing that moves sits behind the lane. A new
 * world fades in over the old one, which holds where the trip left it.
 *
 * Some paintings have their own articulated scenery and weather.
 * WorldScenery holds each piece on that painting until its fade completes.
 */
import type { FuryArt } from '../art';
import { stageParts, venuePainting } from '../players/program';
import type { Venue } from '../../sim/content/venues';
import { Flock, type FlockKind } from '../scenery/flock';
import { Painting } from '../scenery/painting';
import { sceneryCast } from '../scenery/booking';
import { Container, Texture } from 'pixi.js';
import { SkyStrip } from '../fx/sky-strip';
import type {
  GpuScope,
  RenderHost,
} from '../../../../../packages/render/src/index';
import type { RealmId } from '../../sim/content/realms';

/**
 * One world's layers: the colour (0xRRGGBB) and strongest alpha of its
 * clouds, then of its haze, then what crosses its sky and in what colour.
 */
type Recipe = readonly [
  clouds: number,
  cloudAlpha: number,
  haze: number,
  hazeAlpha: number,
  flock: FlockKind,
  flockColor: number,
];

/** Pale, thin wisps keep detail on both the night paintings and their daylight return trips. */
export const SKY_INKS: Readonly<Record<RealmId, Recipe>> = {
  farm: [0xffffff, 0.12, 0xf0f8ff, 0.08, 'bird', 0x2c3a46],
  candy: [0xfff5ef, 0.11, 0xffedef, 0.08, 'bird', 0x6a2c48],
  carnival: [0xeff6ff, 0.08, 0xf4ecff, 0.06, 'bat', 0x140c22],
  office: [0xfff7ef, 0.1, 0xeff9ee, 0.08, 'bird', 0x3b4642],
  moon: [0xf3ecff, 0.08, 0xf2eaff, 0.06, 'dust', 0x5c3d78],
  afterlife: [0xfff3fb, 0.12, 0xf6efff, 0.08, 'bird', 0xfbf6ff],
  reef: [0xebffff, 0.11, 0xeaffff, 0.08, 'fish', 0x0e5a6c],
  feast: [0xfff5ef, 0.1, 0xfff1e9, 0.07, 'steam', 0xfffaf0],
  jurassic: [0xfff6f2, 0.11, 0xf2fee9, 0.08, 'bird', 0x3a2f24],
  opera: [0xffeff8, 0.09, 0xf9ecff, 0.07, 'bat', 0x1a0a20],
  gut: [0xfff0f4, 0.1, 0xffe9ef, 0.08, 'bubble', 0xfff6fa],
  clock: [0xecf4ff, 0.1, 0xeaf2ff, 0.08, 'bird', 0x1a2044],
  hearse: [0xeaf5ff, 0.06, 0xeee3ff, 0.038, 'bat', 0x1c142d],
  chapel: [0xfff5ef, 0.07, 0xffedef, 0.04, 'bird', 0x724452],
  pier: [0xfff2df, 0.065, 0xffefde, 0.047, 'bird', 0x32254a],
  morgue: [0xddeefe, 0.086, 0xeeffff, 0.052, 'dust', 0xc6f9ff],
  nebula: [0xecf4ff, 0.07, 0xfffaff, 0.045, 'dust', 0xfffeb5],
  flume: [0xedf4fe, 0.074, 0xdff0fc, 0.051, 'bubble', 0xe2eeff],
  cistern: [0xe3f4ff, 0.061, 0xe1fafc, 0.05, 'fish', 0x11435a],
  diner: [0xfff3e1, 0.06, 0xffe9d5, 0.038, 'steam', 0xfff0ce],
  ashes: [0xffeada, 0.062, 0xffebd8, 0.041, 'steam', 0xffd983],
  aviary: [0xfbf1ff, 0.077, 0xfbeeff, 0.05, 'bird', 0x331641],
  crypt: [0xfff0dc, 0.045, 0xffedda, 0.03, 'bat', 0x260f26],
  noon: [0xdeeaff, 0.055, 0xf4f5ff, 0.035, 'dust', 0xfff1a1],
};

/** Share of the track's roll each layer follows, far to near as they are drawn; the crowd and the track follow all of it. */
const DEPTH = { painting: 0.08, clouds: 0.1, flock: 0.14, haze: 0.3 } as const;

/** Seconds a new world takes to fade in over the old one. */
const FADE_S = 0.6;
/** Share of the lane's headroom the haze reaches above the top of the lane. */
const HAZE_RISE = 0.35;

/** The current drawing surface sets the sky's clip and pixel grid. */
export type SceneryHost = Pick<RenderHost, 'scope' | 'quality' | 'renderer'>;

/** The part of games/fury/src/view/stage.ts#Layout the scenery is fitted to, in CSS px. */
export interface SceneryFit {
  readonly width: number;
  readonly ground: number;
  /** Top of the strip the fight happens in. */
  readonly lane: number;
  /** px a world unit. */
  readonly zoom: number;
}

/** One world's layers, far to near: its painting, its clouds, its flock and its haze. */
class WorldScenery {
  readonly view = new Container({ label: 'world-scenery' });
  /** False once a newer world has come: this one holds where the track left it. */
  following = true;
  private readonly scope: GpuScope;
  private readonly host: SceneryHost;
  readonly painting: Painting;
  private readonly clouds: SkyStrip | null;
  private readonly haze: SkyStrip;
  private readonly flock: Flock;
  /** Seconds this world has been on screen. */
  private clock = 0;
  private x = 0;

  /** The venue's layers share a scope with its painting. */
  constructor(
    host: SceneryHost,
    scenes: GpuScope,
    venue: Venue,
    picture: Texture,
    art: FuryArt,
    fade: number,
  ) {
    const [clouds, cloudAlpha, haze, hazeAlpha, kind, color] =
      SKY_INKS[venue.id];
    this.scope = scenes.child(venue.id);
    this.host = host;
    this.painting = new Painting(picture, art, venue, fade);
    this.clouds =
      this.painting.wind || venue.id === 'flume'
        ? null
        : this.scope.own(new SkyStrip('clouds', clouds, cloudAlpha));
    this.haze = this.scope.own(new SkyStrip('haze', haze, hazeAlpha));
    this.flock = new Flock(kind, color);
    this.view.addChild(this.painting.view);
    if (this.clouds) this.view.addChild(this.clouds.view);
    this.view.addChild(this.flock.view, this.haze.view);
  }

  /** Fits every layer: the clouds fill the sky above the lane, the haze rises out of the track to just above it. */
  fit(f: SceneryFit) {
    this.painting.fit(f.width, f.ground, f.lane);
    const top = Math.max(0, f.lane - (f.ground - f.lane) * HAZE_RISE);
    this.clouds?.fit(f.width, 0, f.lane);
    this.haze.fit(f.width, top, f.ground);
    this.flock.fit(f.width, f.ground, f.zoom);
  }

  /**
   * Moves the layers on by `dt` seconds, the track rolled `x` px (left is
   * negative) while this world follows it.
   * @hot
   */
  frame(x: number, dt: number, sway: number) {
    this.clock += dt;
    if (this.following) this.x = x;
    const { renderer, quality } = this.host;
    const tier = quality.get();
    this.painting.place(this.x * DEPTH.painting, this.clock, tier);
    this.clouds?.frame(this.x * DEPTH.clouds, this.clock, sway, tier, renderer);
    this.haze.frame(this.x * DEPTH.haze, this.clock, sway, tier, renderer);
    this.flock.frame(this.x * DEPTH.flock, this.clock);
  }

  /** Frees the strips, the painting and the flock; the picture stays. */
  dispose() {
    this.scope.dispose();
    this.view.destroy({ children: true, context: true });
  }
}

/**
 * The stage's scenery: the world on screen and, for FADE_S after a change,
 * the one it replaced underneath it. Owned by the render host's level
 * scope, so a level's end frees it even before the stage does.
 */
export class Scenery {
  readonly view = new Container({ label: 'scenery' });
  private readonly host: SceneryHost;
  private readonly art: FuryArt;
  private readonly scope: GpuScope;
  private shown: WorldScenery | null = null;
  private leaving: WorldScenery | null = null;
  private next: { venue: Venue; instant: boolean } | null = null;
  private size: SceneryFit = { width: 1, ground: 1, lane: 1, zoom: 1 };
  private fade = 1;

  /** Scenery drawn on `host`, in a scope of its level. */
  constructor(host: SceneryHost, art: FuryArt) {
    this.art = art;
    this.host = host;
    this.scope = host.scope('level').child('scenery');
  }

  /** A departing backdrop can finish its motion without catching the next fight's kicks. */
  get live() {
    return this.next ? undefined : this.shown?.painting;
  }

  /** The plate and its moving props enter together even on a slow connection. */
  show(venue: Venue, instant: boolean) {
    this.next = { venue, instant };
  }

  /** Fits every layer to the stage's new layout. */
  resize(fit: SceneryFit) {
    this.size = fit;
    if (this.scope.disposed) return;
    this.shown?.fit(fit);
    this.leaving?.fit(fit);
  }

  /**
   * Moves the scenery on by `dt` seconds of the frame's time for `scroll`,
   * all of it `sway` px right for the camera's shake.
   */
  frame(dt: number, scroll: number, sway: number) {
    if (this.scope.disposed) return false;
    const arrived = this.admit();
    this.view.x = sway;
    const x = -scroll * this.size.zoom;
    this.shown?.frame(x, dt, sway);
    this.leaving?.frame(x, dt, sway);
    return arrived || this.crossfade(dt);
  }

  private ready(level: number) {
    const parts = stageParts(level);
    return (
      (!parts || this.art.get(parts).source !== Texture.EMPTY.source) &&
      (sceneryCast(level)?.waterReady(level, this.art) ?? true)
    );
  }

  /** Builds the world `show` asked for, the one up now leaving or gone. */
  private admit() {
    const next = this.next;
    if (next === null) return false;
    const picture = this.art.get(venuePainting(next.venue));
    if (picture.source === Texture.EMPTY.source) return false;
    if (!this.ready(next.venue.level)) return false;
    this.next = null;
    const world = new WorldScenery(
      this.host,
      this.scope,
      next.venue,
      picture,
      this.art,
      next.instant || !this.shown ? 0 : FADE_S,
    );
    world.fit(this.size);
    this.leaving?.dispose();
    this.leaving = next.instant ? null : this.shown;
    if (next.instant) this.shown?.dispose();
    if (this.leaving) this.leaving.following = false;
    this.shown = world;
    this.fade = this.leaving ? 0 : 1;
    world.view.alpha = this.fade;
    this.view.addChild(world.view);
    // An opening demolition used the old sky but there was no outgoing world to fade.
    return !next.instant && !this.leaving;
  }

  private crossfade(dt: number) {
    if (this.leaving === null || this.shown === null) return false;
    this.fade = Math.min(1, this.fade + dt / FADE_S);
    this.shown.view.alpha = this.fade;
    if (this.fade < 1) return false;
    this.leaving.dispose();
    this.leaving = null;
    return true;
  }

  /** Frees every world's layers; the pictures stay. */
  dispose() {
    this.scope.dispose();
    this.view.destroy({ children: true, context: true });
  }
}
