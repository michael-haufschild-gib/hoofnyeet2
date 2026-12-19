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
import { waterReady } from '../scenery/water';
import { Color, Container, Texture } from 'pixi.js';
import {
  definePass,
  type GpuScope,
  ParallaxBackdrop,
  PASS_GLSL,
  type RenderHost,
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
/** px the cloud and haze strips reach past either side of the screen, for the shake. */
const BLEED = 48;
/** Share of the lane's headroom the haze reaches above the top of the lane. */
const HAZE_RISE = 0.35;
/**
 * Fury's sky strip: fbm wisps in uTint at most uAlpha strong. uShape holds
 * the noise's x and y frequency a px and how fast it evolves a second; uBand
 * the shares of the strip's height it fades in by and out from, then the
 * noise level where it starts and where it is full. uScroll moves it, uTime
 * evolves it. The cheap tier draws one octave; from tier 2 it is off.
 */
const SKY_STRIP = definePass({
  id: 'fury-sky-strip',
  essential: false,
  glsl: `${PASS_GLSL.hash}${PASS_GLSL.noise}uniform float uTime;
uniform float uScroll;
uniform vec3 uTint;
uniform float uAlpha;
uniform vec4 uShape;
uniform vec4 uBand;
void main() {
  float cover = texture(uTexture, vTextureCoord).a;
  vec2 px = vUnit * vSize.xy;
  vec2 p = vec2(px.x - uScroll, px.y) * uShape.xy + vec2(0.0, uTime * uShape.z);
#ifdef KILN_CHEAP
  float n = noise(p) * 0.9;
#else
  float n = fbm(p);
#endif
  float body = smoothstep(0.0, uBand.x, vUnit.y) * (1.0 - smoothstep(uBand.y, 1.0, vUnit.y));
  float a = smoothstep(uBand.z, uBand.w, n) * body * uAlpha;
  finalColor = vec4(uTint * a, a) * cover;
}
`,
  uniforms: {
    uTime: { value: 0, type: 'f32' },
    uScroll: { value: 0, type: 'f32' },
    uTint: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
    uAlpha: { value: 0, type: 'f32' },
    uShape: { value: new Float32Array(4), type: 'vec4<f32>' },
    uBand: { value: new Float32Array(4), type: 'vec4<f32>' },
  },
  mode: (tier) => (tier === 0 ? 'full' : tier === 1 ? 'cheap' : 'off'),
});

/** How a sky strip is shaped (SKY_STRIP's uShape and uBand), how deep it sits and how fast it drifts on its own, in px a second. */
interface StripLook {
  readonly shape: readonly number[];
  readonly band: readonly number[];
  readonly depth: number;
  readonly drift: number;
}

/** Long wisps high in the sky, slowly changing shape as they drift. */
const CLOUDS: StripLook = {
  shape: [0.0032, 0.009, 0.006, 0],
  band: [0.16, 0.6, 0.42, 0.74],
  depth: DEPTH.clouds,
  drift: 7,
};

/** A soft, still band over the horizon that moves only when the track rolls. */
const HAZE: StripLook = {
  shape: [0.0022, 0.006, 0, 0],
  band: [0.45, 0.86, -0.5, 1.3],
  depth: DEPTH.haze,
  drift: 0,
};

/** What the scenery is drawn with: the render host's scopes, its quality tier and its passes. */
export type SceneryHost = Pick<RenderHost, 'scope' | 'quality' | 'passes'>;

/** The part of games/fury/src/view/stage.ts#Layout the scenery is fitted to, in CSS px. */
export interface SceneryFit {
  readonly width: number;
  readonly ground: number;
  /** Top of the strip the fight happens in. */
  readonly lane: number;
  /** px a world unit. */
  readonly zoom: number;
}

/** A sky strip shaped by `look` in `color` at most `alpha` strong, one ParallaxBackdrop owned by `scope`. */
function skyStrip(
  host: SceneryHost,
  scope: GpuScope,
  look: StripLook,
  color: number,
  alpha: number,
) {
  const pass = host.passes.use(SKY_STRIP, scope);
  pass.uniforms.uTint.set(new Color(color).toRgbArray());
  pass.uniforms.uAlpha = alpha;
  pass.uniforms.uShape.set(look.shape);
  pass.uniforms.uBand.set(look.band);
  return new ParallaxBackdrop(scope, {
    layers: [{ fill: pass, depth: look.depth, drift: look.drift, lastTier: 1 }],
    quality: host.quality,
    width: 1,
    height: 1,
  });
}

/** One world's layers, far to near: its painting, its clouds, its flock and its haze. */
class WorldScenery {
  readonly view = new Container({ label: 'world-scenery' });
  /** False once a newer world has come: this one holds where the track left it. */
  following = true;
  private readonly scope: GpuScope;
  private readonly quality: SceneryHost['quality'];
  readonly painting: Painting;
  private readonly clouds: ParallaxBackdrop | null;
  private readonly haze: ParallaxBackdrop;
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
    this.quality = host.quality;
    this.painting = new Painting(picture, art, venue, fade);
    this.clouds = this.painting.wind
      ? null
      : skyStrip(host, this.scope, CLOUDS, clouds, cloudAlpha);
    this.haze = skyStrip(host, this.scope, HAZE, haze, hazeAlpha);
    this.flock = new Flock(kind, color);
    this.view.addChild(this.painting.view);
    if (this.clouds) this.view.addChild(this.clouds.view);
    this.view.addChild(this.flock.view, this.haze.view);
  }

  /** Fits every layer: the clouds fill the sky above the lane, the haze rises out of the track to just above it. */
  fit(f: SceneryFit) {
    this.painting.fit(f.width, f.ground, f.lane);
    const top = Math.max(0, f.lane - (f.ground - f.lane) * HAZE_RISE);
    this.clouds?.resize(f.width + BLEED * 2, Math.max(1, f.lane));
    this.clouds?.view.position.set(-BLEED, 0);
    this.haze.resize(f.width + BLEED * 2, Math.max(1, f.ground - top));
    this.haze.view.position.set(-BLEED, top);
    this.flock.fit(f.width, f.ground, f.zoom);
  }

  /**
   * Moves the layers on by `dt` seconds, the track rolled `x` px (left is
   * negative) while this world follows it.
   * @hot
   */
  frame(x: number, dt: number) {
    this.clock += dt;
    if (this.following) this.x = x;
    this.painting.place(
      this.x * DEPTH.painting,
      this.clock,
      this.quality.get(),
    );
    this.clouds?.frame(this.x, this.clock);
    this.haze.frame(this.x, this.clock);
    this.flock.frame(this.x * DEPTH.flock, this.clock);
  }

  /** Frees the strips and their passes, then the painting and the flock; the picture stays. */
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
    this.admit();
    this.view.x = sway;
    const x = -scroll * this.size.zoom;
    this.shown?.frame(x, dt);
    this.leaving?.frame(x, dt);
    return this.crossfade(dt);
  }

  private ready(level: number) {
    const parts = stageParts(level);
    return (
      (!parts || this.art.get(parts).source !== Texture.EMPTY.source) &&
      waterReady(level, this.art)
    );
  }

  /** Builds the world `show` asked for, the one up now leaving or gone. */
  private admit() {
    const next = this.next;
    if (next === null) return;
    const picture = this.art.get(venuePainting(next.venue));
    if (picture.source === Texture.EMPTY.source) return;
    if (!this.ready(next.venue.level)) return;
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
