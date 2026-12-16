/**
 * sin and cos, ports of FreeBSD msun (s_sin.c, s_cos.c, k_sin.c, k_cos.c,
 * e_rem_pio2.c): reduce x by multiples of π/2 to |r| ≤ π/4 carried as
 * hi + lo, then evaluate a minimax polynomial in r. Error below 1 ulp for
 * every finite x.
 */

import { reduceLarge } from './reduce-large.ts';
import { magnitude, reduced } from './shared.ts';

const S1 = -0.16666666666666632;
const S2 = 0.00833333333332249;
const S3 = -0.0001984126982985795;
const S4 = 0.0000027557313707070068;
const S5 = -2.5050760253406863e-8;
const S6 = 1.58969099521155e-10;
const C1 = 0.0416666666666666;
const C2 = -0.001388888888887411;
const C3 = 0.00002480158728947673;
const C4 = -2.7557314351390663e-7;
const C5 = 2.087572321298175e-9;
const C6 = -1.1359647557788195e-11;

/** fdlibm compares high words; these are the exact bounds those tests draw. */
const PIO4_BOUND = 0.7853984832763672;
const SIN_TINY = 1.4901161193847656e-8;
const COS_TINY = 1.0536709282860102e-8;
const MEDIUM_LIMIT = 1647099;

/** 2/π, and π/2 cut into 33-bit pieces (PIO2_n) with their tails (PIO2_nT). */
const INV_PIO2 = 0.6366197723675814;
const PIO2_1 = 1.5707963267341256;
const PIO2_1T = 6.077100506506192e-11;
const PIO2_2 = 6.077100506303966e-11;
const PIO2_2T = 2.0222662487959506e-21;
const PIO2_3 = 2.0222662487111665e-21;
const PIO2_3T = 8.4784276603689e-32;
/** 1.5·2^52: adding and subtracting it rounds a double to an integer. */
const TO_INT = 6755399441055744;
const TWO_M16 = 0.0000152587890625;
const TWO_M49 = 1.7763568394002505e-15;

/** sin(x + y) for |x + y| ≤ π/4; `tail` false means y is 0. */
function kernelSin(x: number, y: number, tail: boolean): number {
  const z = x * x;
  const w = z * z;
  const r = S2 + z * (S3 + z * S4) + z * w * (S5 + z * S6);
  const v = z * x;
  if (!tail) return x + v * (S1 + z * r);
  return x - (z * (0.5 * y - v * r) - y - v * S1);
}

/** cos(x + y) for |x + y| ≤ π/4. */
function kernelCos(x: number, y: number): number {
  const z = x * x;
  const w = z * z;
  const r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6));
  const hz = 0.5 * z;
  const one = 1 - hz;
  return one + (1 - one - hz + (z * r - x * y));
}

/**
 * Cody–Waite reduction for |x| < MEDIUM_LIMIT: writes x − n·π/2 into
 * `reduced` and returns n. A second and third piece of π/2 join in when
 * the first pass cancels more than 16, then 49, bits.
 */
function reduceMedium(x: number): number {
  const n = x * INV_PIO2 + TO_INT - TO_INT;
  const limit = magnitude(x);
  let r = x - n * PIO2_1;
  let w = n * PIO2_1T;
  let hi = r - w;
  if (magnitude(hi) < limit * TWO_M16) {
    let t = r;
    w = n * PIO2_2;
    r = t - w;
    w = n * PIO2_2T - (t - r - w);
    hi = r - w;
    if (magnitude(hi) < limit * TWO_M49) {
      t = r;
      w = n * PIO2_3;
      r = t - w;
      w = n * PIO2_3T - (t - r - w);
      hi = r - w;
    }
  }
  reduced.hi = hi;
  reduced.lo = r - hi - w;
  return n;
}

/** The quadrant (n mod 4, in 0..3) of x after writing its reduction. */
function quadrant(x: number): number {
  const n = magnitude(x) < MEDIUM_LIMIT ? reduceMedium(x) : reduceLarge(x);
  return n - 4 * Math.floor(n / 4);
}

/** sin(x) within 1 ulp; sin(-0) is -0, sin(±Infinity) and sin(NaN) are NaN. */
export function sin(x: number): number {
  const ax = magnitude(x);
  if (ax < PIO4_BOUND) return ax < SIN_TINY ? x : kernelSin(x, 0, false);
  if (!Number.isFinite(x)) return x - x;
  const q = quadrant(x);
  const { hi, lo } = reduced;
  if (q === 0) return kernelSin(hi, lo, true);
  if (q === 1) return kernelCos(hi, lo);
  if (q === 2) return -kernelSin(hi, lo, true);
  return -kernelCos(hi, lo);
}

/** cos(x) within 1 ulp; cos(±Infinity) and cos(NaN) are NaN. */
export function cos(x: number): number {
  const ax = magnitude(x);
  if (ax < PIO4_BOUND) return ax < COS_TINY ? 1 : kernelCos(x, 0);
  if (!Number.isFinite(x)) return x - x;
  const q = quadrant(x);
  const { hi, lo } = reduced;
  if (q === 0) return kernelCos(hi, lo);
  if (q === 1) return -kernelSin(hi, lo, true);
  if (q === 2) return -kernelCos(hi, lo);
  return kernelSin(hi, lo, true);
}
