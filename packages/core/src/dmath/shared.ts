/**
 * Exact helpers the dmath functions share. Everything in dmath is built from
 * + - * /, Math.sqrt and Math.floor on doubles, which IEEE 754 defines to the
 * bit, so every engine returns the same bits.
 */

/** |x| by comparison and negation, with |-0| = 0 as Math.abs gives. */
export function magnitude(x: number): number {
  if (x < 0) return -x;
  return x === 0 ? 0 : x;
}

/** True for negative numbers and -0. */
export function isNegative(x: number): boolean {
  return x < 0 || (x === 0 && 1 / x < 0);
}

/**
 * 2^n, exact, for an integer n in [-1074, 1023]: a product of exact powers
 * of two, by binary exponentiation.
 */
export function pow2(n: number): number {
  let base = n < 0 ? 0.5 : 2;
  let m = n < 0 ? -n : n;
  let power = 1;
  while (m > 0) {
    const half = Math.floor(m / 2);
    if (m !== 2 * half) power *= base;
    m = half;
    if (m > 0) base *= base;
  }
  return power;
}

/**
 * A reduced trigonometric argument as a sum hi + lo (|lo| ≤ ulp(hi) / 2),
 * written by the reductions and read straight after by sin and cos.
 */
export const reduced = { hi: 0, lo: 0 };
