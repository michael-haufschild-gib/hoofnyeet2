/**
 * x^n for integer n by binary exponentiation in double-double arithmetic
 * (Dekker's exact products, no fused multiply-add), so the result is the
 * correctly rounded power in all but near-halfway cases: within 1 ulp while
 * the result is a normal double. Powers of two are exact.
 */

import { magnitude } from './shared.ts';

/** 2^27 + 1, Veltkamp's splitter for 53-bit doubles. */
const SPLITTER = 134217729;
/** Above 2^995 the split itself could overflow; such products skip the error term. */
const SPLIT_LIMIT = 3.3484643974570854e299;

/** The low half of the last product mul returned. */
let low = 0;

/** a·b − p exactly, for p = a·b rounded (0 when a or b is too large to split). */
function productError(a: number, b: number, p: number): number {
  if (!(magnitude(a) < SPLIT_LIMIT && magnitude(b) < SPLIT_LIMIT)) return 0;
  let c = SPLITTER * a;
  const ah = c - (c - a);
  const al = a - ah;
  c = SPLITTER * b;
  const bh = c - (c - b);
  const bl = b - bh;
  return al * bl - (p - ah * bh - al * bh - ah * bl);
}

/**
 * (ah + al)·(bh + bl) as a double-double: returns the high half and leaves
 * the low half in `low`. Zero, infinite and NaN products pass through.
 */
function mul(ah: number, al: number, bh: number, bl: number): number {
  const p = ah * bh;
  if (p === 0 || !Number.isFinite(p)) {
    low = 0;
    return p;
  }
  const e = productError(ah, bh, p) + (ah * bl + al * bh);
  const hi = p + e;
  low = e - (hi - p);
  return hi;
}

/** 1/x as a double-double: returns the high half, the low half in `low`. */
function reciprocal(x: number): number {
  const q = 1 / x;
  if (q === 0 || !Number.isFinite(q)) {
    low = 0;
    return q;
  }
  const p = q * x;
  const r = (1 - p - productError(q, x, p)) / x;
  const hi = q + r;
  low = r - (hi - q);
  return hi;
}

/**
 * x^n for an integer n (any sign); NaN when n is not an integer.
 * ipow(x, 0) is 1 for every x, as with Math.pow.
 */
export function ipow(x: number, n: number): number {
  if (!Number.isInteger(n)) return (n - n) / (n - n);
  let bh = x;
  let bl = 0;
  if (n < 0) {
    bh = reciprocal(x);
    bl = low;
  }
  let m = n < 0 ? -n : n;
  let rh = 1;
  let rl = 0;
  while (m > 0) {
    const half = Math.floor(m / 2);
    if (m !== 2 * half) {
      rh = mul(rh, rl, bh, bl);
      rl = low;
    }
    m = half;
    if (m > 0) {
      bh = mul(bh, bl, bh, bl);
      bl = low;
    }
  }
  return rh;
}
