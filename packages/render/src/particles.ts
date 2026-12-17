/**
 * ParticleField: short-lived sprites (sparks, gore, confetti) kept as
 * structure-of-arrays, advanced once per sim tick and drawn into a Pixi
 * ParticleContainer between the previous tick and this one.
 */

import type { Tier } from '@kiln/core';
import { Particle, type ParticleContainer, type Texture } from 'pixi.js';

/** One particle to spawn. Units: px, seconds, radians. */
export interface ParticleInit {
  readonly x: number;
  readonly y: number;
  /** Velocity, px a second. */
  readonly vx: number;
  readonly vy: number;
  /** Seconds it lives. */
  readonly life: number;
  /** Scale of its frame. */
  readonly size: number;
  /** Index into the field's frames (default 0). */
  readonly frame?: number;
  /** Downward acceleration, px a second squared (default 0). */
  readonly gravity?: number;
  /** Share of its velocity lost each second, 0 to 1 (default 0). */
  readonly drag?: number;
  /** Share of its fall speed kept when it hits the floor (default 0: it lands and slides). */
  readonly bounce?: number;
  /** Radians a second (default 0). */
  readonly spin?: number;
  readonly rotation?: number;
  /** 0xRRGGBB (default white). */
  readonly tint?: number;
  /** Opacity at birth, 0 to 1 (default 1); it fades out over the last FADE_SHARE of its life. */
  readonly alpha?: number;
}

/**
 * Share of the field's cap each quality tier may fill: tiers 0 to 2 keep
 * every particle, tier 3 half (resolution and costly passes give way first).
 */
export const TIER_PARTICLES = Object.freeze({ 0: 1, 1: 1, 2: 1, 3: 0.5 });

/** Share of a particle's life over which it fades out. */
export const FADE_SHARE = 0.3;

/** Share of its sideways speed a particle keeps each time it touches the floor. */
const FLOOR_GRIP = 0.6;

/**
 * A fixed number of particles in typed arrays: spawn fills a slot, step
 * advances every live one by a tick and frees the dead (the last live one
 * moves into its slot), draw writes them into a ParticleContainer.
 * Nothing is allocated after the constructor, so step and draw cost no
 * garbage. Advance it in a presenter's tick and draw it in its frame:
 * pixels are then a function of the ticks, whatever the display rate.
 */
export class ParticleField {
  /** Most particles alive at once. */
  readonly cap: number;
  private readonly frames: readonly Texture[];
  private readonly sprites: Particle[];
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly size: Float32Array;
  private readonly gravity: Float32Array;
  private readonly drag: Float32Array;
  private readonly bounce: Float32Array;
  private readonly spin: Float32Array;
  private readonly rot: Float32Array;
  private readonly prot: Float32Array;
  private readonly alpha: Float32Array;
  private readonly bgr: Uint32Array;
  private readonly frame: Uint16Array;
  /** Every column, for moving a particle between slots. */
  private readonly columns: readonly (
    | Float32Array
    | Uint32Array
    | Uint16Array
  )[];
  private live = 0;
  private limit: number;

  /**
   * A field of at most `cap` particles, each drawn with one of `frames`
   * (textures of one source, as a ParticleContainer draws one source).
   */
  constructor(cap: number, frames: readonly Texture[]) {
    if (!Number.isSafeInteger(cap) || cap < 1 || cap > 65_535)
      throw new RangeError(
        `[AGENT FIX]: a ParticleField cap is a whole number from 1 to 65535, not ${cap}.`,
      );
    const first = frames[0];
    if (first === undefined)
      throw new RangeError(
        '[AGENT FIX]: a ParticleField draws with at least one frame texture.',
      );
    this.cap = cap;
    this.limit = cap;
    this.frames = frames;
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.px = new Float32Array(cap);
    this.py = new Float32Array(cap);
    this.vx = new Float32Array(cap);
    this.vy = new Float32Array(cap);
    this.age = new Float32Array(cap);
    this.life = new Float32Array(cap);
    this.size = new Float32Array(cap);
    this.gravity = new Float32Array(cap);
    this.drag = new Float32Array(cap);
    this.bounce = new Float32Array(cap);
    this.spin = new Float32Array(cap);
    this.rot = new Float32Array(cap);
    this.prot = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    this.bgr = new Uint32Array(cap);
    this.frame = new Uint16Array(cap);
    this.columns = [
      this.x,
      this.y,
      this.px,
      this.py,
      this.vx,
      this.vy,
      this.age,
      this.life,
      this.size,
      this.gravity,
      this.drag,
      this.bounce,
      this.spin,
      this.rot,
      this.prot,
      this.alpha,
      this.bgr,
      this.frame,
    ];
    this.sprites = Array.from({ length: cap }, () => {
      const sprite = new Particle(first);
      sprite.anchorX = 0.5;
      sprite.anchorY = 0.5;
      return sprite;
    });
  }

  /** Particles alive now. */
  get count(): number {
    return this.live;
  }

  /**
   * Caps live particles at `tier`'s share (TIER_PARTICLES): spawn refuses
   * past it; the living keep living. A field does not watch the host's
   * tier: its presenter calls this with RenderHost.quality's tier at start
   * and from quality.subscribe, or the field keeps its whole cap at tier 3.
   */
  setTier(tier: Tier): void {
    this.limit = Math.max(1, Math.floor(this.cap * TIER_PARTICLES[tier]));
  }

  /**
   * Starts a particle; returns its slot, or -1 when the field is at its
   * limit. A slot stays this particle's only until the next step frees one.
   */
  spawn(p: ParticleInit): number {
    if (this.live >= this.limit) return -1;
    const frame = this.frameOf(p);
    const i = this.live;
    this.live += 1;
    this.x[i] = this.px[i] = p.x;
    this.y[i] = this.py[i] = p.y;
    this.vx[i] = p.vx;
    this.vy[i] = p.vy;
    this.age[i] = 0;
    this.life[i] = Math.max(p.life, 1e-6);
    this.size[i] = p.size;
    this.alpha[i] = p.alpha ?? 1;
    this.bgr[i] = toBgr(p.tint ?? 0xffffff);
    this.frame[i] = frame;
    this.forces(i, p);
    return i;
  }

  /**
   * Advances every particle by `dt` seconds (one sim tick): gravity, drag,
   * spin, and the floor at `floorY` px (y grows downwards), which a
   * particle bounces on or lands and slides along. Frees those whose life
   * ran out. Allocates nothing.
   * @hot
   */
  step(dt: number, floorY: number): void {
    let i = 0;
    while (i < this.live) {
      const age = cell(this.age, i) + dt;
      this.age[i] = age;
      if (age >= cell(this.life, i)) {
        this.free(i);
        continue;
      }
      this.move(i, dt, floorY);
      i += 1;
    }
  }

  /**
   * Writes the live particles into `into`, placed `alpha` (0 to 1) of the
   * way from the previous tick to the latest, and hides the free slots.
   * `into` keeps this field's particles as its children; give each field
   * its own container. Allocates nothing.
   * @hot
   */
  draw(into: ParticleContainer, alpha: number): void {
    if (into.particleChildren !== this.sprites)
      into.particleChildren = this.sprites;
    for (let i = 0; i < this.cap; i += 1) {
      const sprite = this.sprites[i];
      if (sprite === undefined) break;
      if (i < this.live) this.place(sprite, i, alpha);
      else this.hide(sprite);
    }
    into.update();
  }

  /** Frees every particle at once (a level ends, Again). */
  clear(): void {
    this.live = 0;
  }

  /** The frame index `p` asks for, checked against the field's frames. */
  private frameOf(p: ParticleInit): number {
    const frame = p.frame ?? 0;
    if (
      !Number.isSafeInteger(frame) ||
      frame < 0 ||
      frame >= this.frames.length
    )
      throw new RangeError(
        `[AGENT FIX]: particle frame ${frame} is not one of the field's ${this.frames.length} frames.`,
      );
    return frame;
  }

  /** Slot `i`'s gravity, drag, bounce and spin from `p`, 0 where it gives none. */
  private forces(i: number, p: ParticleInit): void {
    this.gravity[i] = p.gravity ?? 0;
    this.drag[i] = p.drag ?? 0;
    this.bounce[i] = p.bounce ?? 0;
    this.spin[i] = p.spin ?? 0;
    this.rot[i] = this.prot[i] = p.rotation ?? 0;
  }

  /** One live particle's tick. */
  private move(i: number, dt: number, floorY: number): void {
    const keep = Math.max(0, 1 - cell(this.drag, i) * dt);
    let vx = cell(this.vx, i) * keep;
    let vy = (cell(this.vy, i) + cell(this.gravity, i) * dt) * keep;
    let y = cell(this.y, i) + vy * dt;
    if (y > floorY) {
      y = floorY;
      vy = -vy * cell(this.bounce, i);
      vx *= FLOOR_GRIP;
    }
    this.px[i] = cell(this.x, i);
    this.py[i] = cell(this.y, i);
    this.prot[i] = cell(this.rot, i);
    this.x[i] = cell(this.x, i) + vx * dt;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.rot[i] = cell(this.rot, i) + cell(this.spin, i) * dt;
  }

  /** Moves the last live particle into slot `i`. */
  private free(i: number): void {
    const last = this.live - 1;
    this.live = last;
    if (i === last) return;
    for (const column of this.columns) column.copyWithin(i, last, last + 1);
  }

  private place(sprite: Particle, i: number, alpha: number): void {
    sprite.x = lerp(cell(this.px, i), cell(this.x, i), alpha);
    sprite.y = lerp(cell(this.py, i), cell(this.y, i), alpha);
    sprite.rotation = lerp(cell(this.prot, i), cell(this.rot, i), alpha);
    const size = cell(this.size, i);
    sprite.scaleX = size;
    sprite.scaleY = size;
    const frame = this.frames[cell(this.frame, i)];
    if (frame !== undefined) sprite.texture = frame;
    const left = 1 - cell(this.age, i) / cell(this.life, i);
    const opacity = cell(this.alpha, i) * Math.min(1, left / FADE_SHARE);
    sprite.color = cell(this.bgr, i) + (((opacity * 255) | 0) << 24);
  }

  private hide(sprite: Particle): void {
    sprite.scaleX = 0;
    sprite.scaleY = 0;
    sprite.color = 0;
  }
}

/** Element `i` of a column; 0 past its end, which a live slot never is. */
function cell(
  column: Float32Array | Uint32Array | Uint16Array,
  i: number,
): number {
  return column[i] ?? 0;
}

function lerp(from: number, to: number, alpha: number): number {
  return from + (to - from) * alpha;
}

/** 0xRRGGBB as the 0xBBGGRR a Pixi particle's color carries. */
function toBgr(rgb: number): number {
  return ((rgb & 0xff) << 16) | (rgb & 0xff00) | ((rgb >> 16) & 0xff);
}
