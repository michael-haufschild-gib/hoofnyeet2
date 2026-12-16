/**
 * dmath: the transcendental functions pure code may call. Math.sin and its
 * kin may differ between engines in the last bits, which is enough for a
 * replay recorded in one browser to drift in another. dmath computes them
 * with + - * /, Math.sqrt and Math.floor only (IEEE 754 defines each to the
 * bit), so it returns the same bits everywhere, and stays within 2 ulp of
 * V8's Math; the package's dmath tests measure both.
 */

import { exp } from './dmath/exp.ts';
import { acos, atan2 } from './dmath/inverse.ts';
import { ipow } from './dmath/ipow.ts';
import { magnitude } from './dmath/shared.ts';
import { cos, sin } from './dmath/trig.ts';

/** The dmath functions; each mirrors its Math namesake's special values. */
export interface DMath {
  /** Sine of x radians, below 1 ulp for every finite x. */
  readonly sin: (x: number) => number;
  /** Cosine of x radians, below 1 ulp for every finite x. */
  readonly cos: (x: number) => number;
  /** Angle of the point (x, y) in [−π, π], below 1 ulp, with IEEE signed zeros. */
  readonly atan2: (y: number, x: number) => number;
  /** Arccosine in [0, π], below 1 ulp; NaN outside [−1, 1]. */
  readonly acos: (x: number) => number;
  /** e^x, below 1 ulp; exp(1) is Math.E. */
  readonly exp: (x: number) => number;
  /**
   * x^n for an integer n (else NaN), correctly rounded except near halfway
   * cases while the result is a normal double; powers of two are exact.
   */
  readonly ipow: (x: number, n: number) => number;
  /** √(Σ values²) without overflow: V8's Math.hypot algorithm, bit for bit. */
  readonly hypot: (...values: number[]) => number;
}

/**
 * V8's Math.hypot (math.tq): Infinity if any value is infinite, else NaN if
 * any is NaN; otherwise each value is divided by the largest magnitude and
 * the squares are summed with Kahan compensation.
 */
function hypot(...values: number[]): number {
  let max = 0;
  let nan: number | null = null;
  for (let i = 0; i < values.length; i += 1) {
    const a = magnitude(values[i] ?? 0);
    if (Number.isNaN(a)) nan = a;
    else if (a > max) max = a;
  }
  if (!Number.isFinite(max)) return max;
  if (nan !== null) return nan;
  if (max === 0) return 0;
  let sum = 0;
  let compensation = 0;
  for (let i = 0; i < values.length; i += 1) {
    const n = magnitude(values[i] ?? 0) / max;
    const summand = n * n - compensation;
    const preliminary = sum + summand;
    compensation = preliminary - sum - summand;
    sum = preliminary;
  }
  return Math.sqrt(sum) * max;
}

/**
 * Deterministic transcendentals for pure code: the same bits in every
 * engine, so sims, rigs and physics that call them replay identically in
 * Node, Chromium, WebKit and Firefox.
 */
export const dmath: DMath = { sin, cos, atan2, acos, exp, ipow, hypot };
