/**
 * Easing curves: maps of progress k in [0, 1] to eased progress, exactly 0
 * at 0 and 1 at 1, built from + - * / and dmath so they give the same bits
 * in every engine. Progress outside [0, 1] is clamped first.
 */

import { dmath } from './dmath.ts';

/** k clamped to [0, 1]. */
function unit(k: number): number {
  return Math.min(Math.max(k, 0), 1);
}

const HALF_PI = Math.PI / 2;

/** The overshoot of outBack: about 10 % past the target. */
const BACK = 1.70158;

/**
 * The easing curves. `in*` start slow, `out*` end slow, `inOut*` do both
 * symmetrically; `outBack` overshoots past 1 and settles back.
 */
export const ease = Object.freeze({
  /**
   * Constant speed.
   * @hot
   */
  linear: (k: number): number => unit(k),
  /**
   * k squared.
   * @hot
   */
  inQuad: (k: number): number => unit(k) * unit(k),
  /**
   * The mirror of inQuad: 1 - (1 - k) squared.
   * @hot
   */
  outQuad: (k: number): number => 1 - (1 - unit(k)) * (1 - unit(k)),
  /**
   * inQuad over the first half, outQuad over the second.
   * @hot
   */
  inOutQuad: (k: number): number => {
    const u = unit(k);
    return u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
  },
  /**
   * k cubed.
   * @hot
   */
  inCubic: (k: number): number => unit(k) * unit(k) * unit(k),
  /**
   * The mirror of inCubic: 1 - (1 - k) cubed.
   * @hot
   */
  outCubic: (k: number): number => {
    const v = 1 - unit(k);
    return 1 - v * v * v;
  },
  /**
   * inCubic over the first half, outCubic over the second.
   * @hot
   */
  inOutCubic: (k: number): number => {
    const u = unit(k);
    const v = 1 - u;
    return u < 0.5 ? 4 * u * u * u : 1 - 4 * v * v * v;
  },
  /**
   * A quarter cosine: 1 - cos(k pi / 2).
   * @hot
   */
  inSine: (k: number): number => {
    const u = unit(k);
    return u === 1 ? 1 : 1 - dmath.cos(u * HALF_PI);
  },
  /**
   * A quarter sine: sin(k pi / 2).
   * @hot
   */
  outSine: (k: number): number => dmath.sin(unit(k) * HALF_PI),
  /**
   * Half a cosine wave: (1 - cos(k pi)) / 2.
   * @hot
   */
  inOutSine: (k: number): number => (1 - dmath.cos(unit(k) * Math.PI)) / 2,
  /**
   * Overshoots about 10 % past 1, then settles: 1 + (B + 1)(k - 1)^3 + B(k - 1)^2.
   * @hot
   */
  outBack: (k: number): number => {
    const u = unit(k);
    if (u === 0) return 0;
    const v = u - 1;
    return 1 + (BACK + 1) * v * v * v + BACK * v * v;
  },
  /**
   * The smoothstep polynomial 3k^2 - 2k^3: zero slope at both ends.
   * @hot
   */
  smoothstep: (k: number): number => {
    const u = unit(k);
    return u * u * (3 - 2 * u);
  },
});

/** The name of an easing curve in `ease`. */
export type EaseName = keyof typeof ease;
