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
 * The paintings are single pictures whose towers cross every band of them,
 * so a painting moves as one layer, with mirrored copies either side for
 * its edges; the clouds and the haze are passes, the flock Graphics.
 */

import { Color, Container, Graphics, Sprite, Texture } from 'pixi.js';
import {
  definePass,
  type GpuScope,
  ParallaxBackdrop,
  PASS_GLSL,
  type RenderHost,
} from '../../../../../packages/render/src/index';
import type { RealmId } from '../../sim/content/realms';

/** What crosses a world's sky: a flock of birds, bats or fish, or a drift of dust, steam or bubbles. */
type FlockKind = 'bird' | 'bat' | 'fish' | 'dust' | 'steam' | 'bubble';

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

/** Each world's layers, coloured after its painting: dust drifts through space, steam over the feast and bubbles through the gut. */
const RECIPES: Readonly<Record<RealmId, Recipe>> = {
  farm: [0xffffff, 0.55, 0xdcefff, 0.16, 'bird', 0x2c3a46],
  candy: [0xfff1ea, 0.45, 0xffd2c6, 0.16, 'bird', 0x6a2c48],
  carnival: [0x4d73a6, 0.42, 0x3b2a68, 0.2, 'bat', 0x140c22],
  office: [0xfff6e6, 0.42, 0xdde8d4, 0.15, 'bird', 0x3b4642],
  moon: [0xc07cff, 0.3, 0xb48cff, 0.14, 'dust', 0x5c3d78],
  afterlife: [0xfff3fb, 0.45, 0xead6f6, 0.16, 'bird', 0xfbf6ff],
  reef: [0xe4ffff, 0.32, 0x9fe8f2, 0.18, 'fish', 0x0e5a6c],
  feast: [0xffd8b8, 0.2, 0xffae86, 0.14, 'steam', 0xfffaf0],
  jurassic: [0xfff6f2, 0.45, 0xeaf6d2, 0.16, 'bird', 0x3a2f24],
  opera: [0xb4508e, 0.36, 0x7a3c9e, 0.18, 'bat', 0x1a0a20],
  gut: [0xfff0f4, 0.22, 0xffc2d2, 0.14, 'bubble', 0xfff6fa],
  clock: [0xd6e2ff, 0.38, 0xb4bcf4, 0.16, 'bird', 0x1a2044],
};

/** Share of the track's roll each layer follows, far to near as they are drawn; the crowd and the track follow all of it. */
const DEPTH = { painting: 0.08, clouds: 0.1, flock: 0.14, haze: 0.3 } as const;

/** Share of a painting's height hidden behind the track. */
const SUNK = 0.13;
/** How much past the screen a painting is drawn, for the camera's shake. */
const COVER = 1.04;
/** Seconds a new world takes to fade in over the old one. */
const FADE_S = 0.6;
/** px the cloud and haze strips reach past either side of the screen, for the shake. */
const BLEED = 48;
/** Share of the lane's headroom the haze reaches above the top of the lane. */
const HAZE_RISE = 0.35;
/** Share of the way down to the track a flock flies at: below the score and the streak, well above the lane. */
const FLOCK_HEIGHT = 0.37;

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

/** The track as the arena rolls it: the world it is dressed as, and how far it has rolled in world units. */
export interface SceneryTrack {
  readonly realm: RealmId;
  readonly scroll: number;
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

/** A world's painting, framed as the stage always framed it, with a mirrored copy either side. */
class Painting {
  readonly view = new Container({ label: 'painting' });
  private readonly picture: Texture;
  private readonly copies: Sprite[] = [];
  /** Painted width in px. */
  private span = 0;
  private centre = 0;

  constructor(picture: Texture) {
    this.picture = picture;
    for (let side = -1; side <= 1; side += 1) {
      const copy = new Sprite(picture);
      copy.anchor.set(0.5, 1);
      this.copies.push(this.view.addChild(copy));
    }
  }

  /** Covers a `width` px screen down to the track at `ground`, the painting's foot sunk behind it. */
  fit(width: number, ground: number) {
    const { width: w, height: h } = this.picture;
    const scale = Math.max(width / w, ground / (h * (1 - SUNK))) * COVER;
    this.span = w * scale;
    this.centre = width / 2;
    this.copies.forEach((copy, index) => {
      copy.scale.set(index === 1 ? scale : -scale, scale);
      copy.y = ground + h * scale * SUNK;
    });
  }

  /**
   * Moves the painting `shift` px right; past a painted width the mirrored
   * copies take over, so no edge ever shows.
   * @hot
   */
  place(shift: number) {
    const period = this.span * 2;
    const s = period > 0 ? shift - Math.round(shift / period) * period : 0;
    for (let i = 0; i < this.copies.length; i += 1) {
      const copy = this.copies[i];
      if (copy !== undefined) copy.x = this.centre + s + (i - 1) * this.span;
    }
  }
}

/** Where each member of a flock flies, in px at zoom 1: the leader, then behind and beside it. */
const FORMATION = [
  [0, 0],
  [-17, 7],
  [-31, -4],
  [-46, 9],
] as const;

/** Heights of a drift's motes about the flock's, in px at zoom 1; each drifts a share of the loop behind the one before. */
const SCATTER = [-16, 24, -4, 38, -12, 12] as const;

/**
 * How each kind crosses, at zoom 1: px a second, seconds it rests out of
 * sight between crossings, radians a second it flaps or rocks, and radians
 * it rocks by (0 flaps its wings). A kind that never rests is a drift: its
 * motes spread over the loop instead of flying in FORMATION.
 */
const CROSSING = {
  bird: [28, 9, 7, 0],
  bat: [28, 9, 11, 0],
  fish: [28, 9, 4, 0.1],
  dust: [11, 0, 0.8, 1.4],
  steam: [8, 0, 0.6, 0.3],
  bubble: [7, 0, 1.3, 0.2],
} as const;

/** Seconds into its first crossing a flock starts. */
const LEAD = 14;

/** One member of a flock or a drift, small, at zoom 1, facing right. */
function member(kind: FlockKind, color: number) {
  if (kind === 'dust')
    return new Graphics()
      .poly([-7, -3, -2, -7, 5, -5, 7, 1, 3, 6, -4, 5])
      .fill(color);
  if (kind === 'steam')
    return new Graphics()
      .moveTo(0, 9)
      .bezierCurveTo(-7, 4, 7, -3, 0, -9)
      .stroke({ width: 4, color, alpha: 0.7, cap: 'round' });
  if (kind === 'bubble')
    return new Graphics().ellipse(0, 0, 7, 6).stroke({ width: 1.6, color });
  if (kind === 'fish')
    return new Graphics()
      .ellipse(0, 0, 6, 2.2)
      .fill(color)
      .poly([-4, 0, -9, -3.4, -9, 3.4])
      .fill(color);
  if (kind === 'bat')
    return new Graphics()
      .poly([
        -9, -4, -5, -1, -2, -2, 0, 1, 2, -2, 5, -1, 9, -4, 6, 1, 3, 0, 0, 3, -3,
        0, -6, 1,
      ])
      .fill(color);
  return new Graphics()
    .moveTo(-7, -3)
    .quadraticCurveTo(-3, -4, 0, 1)
    .quadraticCurveTo(3, -4, 7, -3)
    .stroke({ width: 1.6, color, cap: 'round', join: 'round' });
}

/**
 * A few birds, bats or fish crossing the sky left to right, then resting out
 * of sight before the next crossing, or dust, steam or bubbles drifting
 * across it without rest. Each enters and leaves past the screen's edges,
 * the track's roll included.
 */
class Flock {
  readonly view = new Container({ label: 'flock' });
  private readonly kind: FlockKind;
  /** Each member's [x, y] from its place in the loop, and the share of the loop it is behind the first. */
  private readonly places: readonly (readonly [number, number, number])[];
  private readonly members: Graphics[];
  private width = 1;
  private height = 0;
  private zoom = 1;

  constructor(kind: FlockKind, color: number) {
    this.kind = kind;
    this.places =
      CROSSING[kind][1] > 0
        ? FORMATION.map(([dx, dy]) => [dx, dy, 0] as const)
        : SCATTER.map((dy, i) => [0, dy, i / SCATTER.length] as const);
    this.members = this.places.map(() =>
      this.view.addChild(member(kind, color)),
    );
  }

  /** Flies across a `width` px screen, high in the sky above the track at `ground`. */
  fit(width: number, ground: number, zoom: number) {
    this.width = width;
    this.height = ground * FLOCK_HEIGHT;
    this.zoom = zoom;
  }

  /**
   * Places the members `time` seconds into their world, the scenery moved
   * `x` px; past the loop's end each wraps round to its start off screen.
   * @hot
   */
  frame(x: number, time: number) {
    const z = this.zoom;
    const [speed, rest, rate, rock] = CROSSING[this.kind];
    const margin = 70 * z;
    const loop = this.width + margin * 2 + rest * speed * z;
    for (let i = 0; i < this.members.length; i += 1) {
      const one = this.members[i];
      const at = this.places[i];
      if (one === undefined || at === undefined) continue;
      const run = (time + LEAD) * speed * z + at[2] * loop + x * DEPTH.flock;
      const phase = time * rate + i * 1.3;
      one.x = -margin + run - Math.floor(run / loop) * loop + at[0] * z;
      // Room for a wing and the scenery's full sway on both sides.
      one.visible = one.x >= -32 * z && one.x <= this.width + 32 * z;
      one.y = this.height + (at[1] + Math.sin(time * 0.7 + i * 1.9) * 3) * z;
      one.rotation = Math.sin(phase) * rock;
      one.scale.set(z, rock > 0 ? z : z * (0.6 + 0.4 * Math.cos(phase)));
    }
  }
}

/** One world's layers, far to near: its painting, its clouds, its flock and its haze. */
class WorldScenery {
  readonly view = new Container({ label: 'world-scenery' });
  /** False once a newer world has come: this one holds where the track left it. */
  following = true;
  private readonly scope: GpuScope;
  private readonly painting: Painting;
  private readonly clouds: ParallaxBackdrop;
  private readonly haze: ParallaxBackdrop;
  private readonly flock: Flock;
  /** Seconds this world has been on screen. */
  private clock = 0;
  private x = 0;

  /** `realm`'s layers over `picture`, in a child of `scenes` named for it. */
  constructor(
    host: SceneryHost,
    scenes: GpuScope,
    realm: RealmId,
    picture: Texture,
  ) {
    const [clouds, cloudAlpha, haze, hazeAlpha, kind, color] = RECIPES[realm];
    this.scope = scenes.child(realm);
    this.painting = new Painting(picture);
    this.clouds = skyStrip(host, this.scope, CLOUDS, clouds, cloudAlpha);
    this.haze = skyStrip(host, this.scope, HAZE, haze, hazeAlpha);
    this.flock = new Flock(kind, color);
    this.view.addChild(this.painting.view, this.clouds.view, this.flock.view);
    this.view.addChild(this.haze.view);
  }

  /** Fits every layer: the clouds fill the sky above the lane, the haze rises out of the track to just above it. */
  fit(f: SceneryFit) {
    this.painting.fit(f.width, f.ground);
    const top = Math.max(0, f.lane - (f.ground - f.lane) * HAZE_RISE);
    this.clouds.resize(f.width + BLEED * 2, Math.max(1, f.lane));
    this.clouds.view.position.set(-BLEED, 0);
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
    this.painting.place(this.x * DEPTH.painting);
    this.clouds.frame(this.x, this.clock);
    this.haze.frame(this.x, this.clock);
    this.flock.frame(this.x, this.clock);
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
  private readonly scope: GpuScope;
  private shown: WorldScenery | null = null;
  private leaving: WorldScenery | null = null;
  private next: { picture: Texture; instant: boolean } | null = null;
  private size: SceneryFit = { width: 1, ground: 1, lane: 1, zoom: 1 };
  private fade = 1;

  /** Scenery drawn on `host`, in a scope of its level. */
  constructor(host: SceneryHost) {
    this.host = host;
    this.scope = host.scope('level').child('scenery');
  }

  /**
   * Puts up the world painted in `picture` on the next frame (the track
   * names the world by then), faded in over the one up now unless `instant`.
   */
  show(picture: Texture, instant: boolean) {
    if (picture.source !== Texture.EMPTY.source)
      this.next = { picture, instant };
  }

  /** Fits every layer to the stage's new layout. */
  resize(fit: SceneryFit) {
    this.size = fit;
    if (this.scope.disposed) return;
    this.shown?.fit(fit);
    this.leaving?.fit(fit);
  }

  /**
   * Moves the scenery on by `dt` seconds of the frame's time for `track`,
   * all of it `sway` px right for the camera's shake.
   */
  frame(dt: number, track: SceneryTrack, sway: number) {
    if (this.scope.disposed) return false;
    this.admit(track.realm);
    this.view.x = sway;
    const x = -track.scroll * this.size.zoom;
    this.shown?.frame(x, dt);
    this.leaving?.frame(x, dt);
    return this.crossfade(dt);
  }

  /** Builds the world `show` asked for, the one up now leaving or gone. */
  private admit(realm: RealmId) {
    const next = this.next;
    if (next === null) return;
    this.next = null;
    const world = new WorldScenery(this.host, this.scope, realm, next.picture);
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
