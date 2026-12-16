/**
 * e^x, a port of FreeBSD msun e_exp.c (the fdlibm exp that V8 ships): reduce
 * x to r = x − k·ln2 with |r| ≤ ln2/2, approximate e^r with a degree-5
 * rational form, scale by 2^k. Error below 1 ulp.
 */

import { magnitude, pow2 } from './shared.ts';

const OVERFLOW = 709.782712893384;
const UNDERFLOW = -745.1332191019411;
/** fdlibm compares high words; these are the exact bounds those tests draw. */
const NEAR_LIMIT = 709.7822265625;
const HALF_LN2 = 0.3465735912322998;
const THREE_HALVES_LN2 = 1.0397205352783203;
const TINY = 3.725290298461914e-9;

const LN2_HI = 0.6931471803691238;
const LN2_LO = 1.9082149292705877e-10;
const INV_LN2 = 1.4426950408889634;
const P1 = 0.16666666666666602;
const P2 = -0.0027777777777015593;
const P3 = 0.00006613756321437934;
const P4 = -0.0000016533902205465252;
const P5 = 4.1381367970572385e-8;
const E = 2.718281828459045;
const HUGE = 1e300;
const TWO_M1000 = 9.332636185032189e-302;
const TWO_1023 = 8.98846567431158e307;

/** e^x at the overflow and underflow edges, or null when x is inside them. */
function edge(x: number): number | null {
  if (Number.isNaN(x)) return x + x;
  if (!Number.isFinite(x)) return x > 0 ? x : 0;
  if (x > OVERFLOW) return HUGE * HUGE;
  if (x < UNDERFLOW) return TWO_M1000 * TWO_M1000;
  return null;
}

/** r − r²·P(r²), the rational form's core: e^r = 1 + 2r / (2 − c(r)). */
function core(r: number): number {
  const t = r * r;
  return r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
}

/**
 * The k of x = k·ln2 + r: ±1 below 1.5·ln2, else x/ln2 ± 1/2 truncated
 * toward zero, as fdlibm rounds it.
 */
function reductionK(x: number, ax: number): number {
  if (ax < THREE_HALVES_LN2) return x < 0 ? -1 : 1;
  const v = INV_LN2 * x + (x < 0 ? -0.5 : 0.5);
  return v < 0 ? -Math.floor(-v) : Math.floor(v);
}

/** y·2^k without overflowing or double rounding on the way. */
function scale(y: number, k: number): number {
  if (k < -1021) return y * pow2(k + 1000) * TWO_M1000;
  if (k === 1024) return y * 2 * TWO_1023;
  return y * pow2(k);
}

/** e^x within 1 ulp; exp(1) is exactly Math.E. */
export function exp(x: number): number {
  const ax = magnitude(x);
  if (!(ax < NEAR_LIMIT)) {
    const done = edge(x);
    if (done !== null) return done;
  }
  if (ax < TINY) return 1 + x;
  if (ax < HALF_LN2) {
    const c = core(x);
    return 1 - ((x * c) / (c - 2) - x);
  }
  if (x === 1) return E;
  const k = reductionK(x, ax);
  const hi = x - k * LN2_HI;
  const lo = k * LN2_LO;
  const r = hi - lo;
  const c = core(r);
  return scale(1 - (lo - (r * c) / (2 - c) - hi), k);
}
