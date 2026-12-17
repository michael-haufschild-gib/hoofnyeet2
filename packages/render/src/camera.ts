/**
 * Camera2D: where the world layer sits on screen, with trauma shake and a
 * zoom kick, after Fury's stage (quarry:lib/fury/view/stage.ts). It is
 * presenter memory: kicked and advanced in ticks, applied in frames
 * between the previous tick and this one.
 */

import { nextRandom, type Stream } from '@kiln/core';
import type { Container } from 'pixi.js';

/** How the camera moves; Fury's feel. Units: seconds, px, radians. */
export const CAMERA_FEEL = Object.freeze({
  /** Trauma lost per second; 1 (a death) settles in about half a second. */
  traumaDecay: 1.9,
  /** Zoom kick decays as exp(-punchDecay · t). */
  punchDecay: 9,
  /** The largest zoom kick: 12 % bigger. */
  punchMax: 0.12,
  /** Shake amplitude at full trauma, in world units (times zoom on screen); it grows with trauma squared. */
  shake: 22,
  /** Vertical shake as a share of the horizontal. */
  shakeY: 0.7,
  /** Roll in radians per px of shake. */
  roll: 0.0004,
  /** Shake frequencies in radians per second: horizontal, vertical, roll. */
  hz: Object.freeze([71, 89, 53] as const),
});

/** The camera's motion at one tick. */
interface Moment {
  trauma: number;
  punch: number;
  /** Seconds of ticks since the camera was made or reset. */
  time: number;
}

/** A full turn in radians. */
const TURN = Math.PI * 2;

/**
 * The world's camera. aim() sets where the world's origin sits on screen
 * and its px per world unit (from the layout); shake() and kick() add
 * trauma and zoom; tick() advances them by one sim tick; apply() places a
 * world layer for the frame. Shake is a function of tick time and of
 * phases drawn from the stream passed to shake(), so it is the same at any
 * display rate.
 */
export class Camera2D {
  private x = 0;
  private y = 0;
  private zoom = 1;
  private readonly now: Moment = { trauma: 0, punch: 0, time: 0 };
  private readonly before: Moment = { trauma: 0, punch: 0, time: 0 };
  private readonly phase = new Float64Array(3);

  /** Trauma now, 0 to 1. */
  get trauma(): number {
    return this.now.trauma;
  }

  /** Zoom kick now, 0 to CAMERA_FEEL.punchMax. */
  get punch(): number {
    return this.now.punch;
  }

  /** Puts the world's origin at screen (`x`, `y`) px, at `zoom` px per world unit. */
  aim(x: number, y: number, zoom: number): void {
    this.x = x;
    this.y = y;
    this.zoom = zoom;
  }

  /**
   * Adds `amount` trauma (1 is a death, 0.2 an ordinary kick), capped at 1.
   * A shake from rest draws its phases from `rng`: a stream keyed by what
   * shook (TickInfo.rng), so a replay shakes the same.
   */
  shake(amount: number, rng: Stream): void {
    if (amount <= 0) return;
    if (this.now.trauma === 0)
      for (let i = 0; i < 3; i += 1) this.phase[i] = nextRandom(rng) * TURN;
    this.now.trauma = Math.min(1, this.now.trauma + amount);
  }

  /** Kicks the zoom by `amount` (0.12 at most in all), which then settles back. */
  kick(amount: number): void {
    if (amount <= 0) return;
    this.now.punch = Math.min(CAMERA_FEEL.punchMax, this.now.punch + amount);
  }

  /**
   * Advances trauma, zoom kick and shake time by `dt` seconds (one tick).
   * @hot
   */
  tick(dt: number): void {
    const { now, before } = this;
    before.trauma = now.trauma;
    before.punch = now.punch;
    before.time = now.time;
    now.trauma = Math.max(0, now.trauma - dt * CAMERA_FEEL.traumaDecay);
    now.punch *= Math.exp(-dt * CAMERA_FEEL.punchDecay);
    now.time += dt;
  }

  /**
   * Places `world` for a frame `alpha` (0 to 1) of the way from the
   * previous tick to the latest: scale, position and roll.
   * @hot
   */
  apply(world: Container, alpha: number): void {
    const punch = this.lerp(this.before.punch, this.now.punch, alpha);
    world.scale.set(this.zoom * (1 + punch));
    world.position.set(this.x + this.swayX(alpha), this.y + this.swayY(alpha));
    world.rotation =
      Math.sin(this.time(alpha) * CAMERA_FEEL.hz[2] + (this.phase[2] ?? 0)) *
      this.power(alpha) *
      CAMERA_FEEL.roll;
  }

  /**
   * Horizontal shake in screen px at `alpha`; a backdrop moves by a share
   * of it for depth (Fury's moves by half).
   * @hot
   */
  swayX(alpha: number): number {
    return (
      Math.sin(this.time(alpha) * CAMERA_FEEL.hz[0] + (this.phase[0] ?? 0)) *
      this.power(alpha)
    );
  }

  /**
   * Vertical shake in screen px at `alpha`.
   * @hot
   */
  swayY(alpha: number): number {
    return (
      Math.cos(this.time(alpha) * CAMERA_FEEL.hz[1] + (this.phase[1] ?? 0)) *
      this.power(alpha) *
      CAMERA_FEEL.shakeY
    );
  }

  /** Back to rest: no trauma, no kick, time 0 (Again). */
  reset(): void {
    for (const moment of [this.now, this.before]) {
      moment.trauma = 0;
      moment.punch = 0;
      moment.time = 0;
    }
    this.phase.fill(0);
  }

  /** Shake amplitude in screen px at `alpha`. */
  private power(alpha: number): number {
    const trauma = this.lerp(this.before.trauma, this.now.trauma, alpha);
    return trauma * trauma * CAMERA_FEEL.shake * this.zoom;
  }

  private time(alpha: number): number {
    return this.lerp(this.before.time, this.now.time, alpha);
  }

  private lerp(from: number, to: number, alpha: number): number {
    return from + (to - from) * alpha;
  }
}
