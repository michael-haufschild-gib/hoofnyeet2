/**
 * Real roots of a quartic on an interval, with no trigonometry and no
 * allocation. The roots of each derivative cut the interval into pieces on
 * which the polynomial is monotone, so a piece whose ends differ in sign
 * holds exactly one root, which Newton steps kept inside the piece settle.
 * A root of even multiplicity touches zero without crossing it and is not
 * reported. The arrays are read through this file's own helpers rather than
 * turn.ts#read: V8 boxed a number per read in these loops when they shared
 * that function with the rest of the solve.
 */

/** Newton or halving steps at most; halving alone pins a root in [0, 1] within 2^-60. */
const STEPS = 60;
/** A step this small ends the search. */
const SETTLED = 1e-16;
/** Coefficients, lowest power first: degree d's polynomial from 5 d, the derivative of degree d + 1's. */
const COEF = new Float64Array(25);
/** Degree d's roots, ascending, from 4 d. */
const ROOTS = new Float64Array(20);
/** The interval searched: its low end, then its high end. */
const SPAN = new Float64Array(2);

/** Coefficient `i` of COEF, which is always in range. @hot */
function coef(i: number): number {
  return COEF[i] ?? 0;
}

/** Entry `i` of ROOTS, which is always in range. @hot */
function rootIn(i: number): number {
  return ROOTS[i] ?? 0;
}

/** The loaded degree-d polynomial at x, by Horner's rule. @hot */
function valueAt(d: number, x: number): number {
  const base = 5 * d;
  let value = coef(base + d);
  for (let i = d - 1; i >= 0; i -= 1) value = value * x + coef(base + i);
  return value;
}

/**
 * The Newton step from `x`, or the bracket's middle when that step leaves
 * it (a flat slope gives no step at all). @hot
 */
function nextGuess(
  x: number,
  gap: number,
  slope: number,
  lo: number,
  hi: number,
): number {
  const next = x - gap / slope;
  return next >= lo && next <= hi ? next : (lo + hi) * 0.5;
}

/**
 * The root of the degree-d polynomial between a and b, where its values
 * differ in sign; a when they do not. Its derivative is degree d - 1's. @hot
 */
function settle(d: number, a: number, b: number): number {
  const rising = valueAt(d, b) > 0;
  let lo = a;
  let hi = b;
  let x = (a + b) * 0.5;
  for (let i = 0; i < STEPS; i += 1) {
    const value = valueAt(d, x);
    if (value > 0 === rising) hi = x;
    else lo = x;
    const next = nextGuess(x, value, valueAt(d - 1, x), lo, hi);
    if (Math.abs(next - x) <= SETTLED) return next;
    x = next;
  }
  return x;
}

/**
 * Finds degree d's roots in SPAN into ROOTS, ascending, from the `turns`
 * roots of its derivative found before; returns how many. @hot
 */
function rootsAt(d: number, turns: number): number {
  let count = 0;
  let a = SPAN[0] ?? 0;
  for (let k = 0; k <= turns; k += 1) {
    const b = k < turns ? rootIn(4 * (d - 1) + k) : (SPAN[1] ?? 0);
    if (valueAt(d, a) > 0 !== valueAt(d, b) > 0) {
      ROOTS[4 * d + count] = settle(d, a, b);
      count += 1;
    }
    a = b;
  }
  return count;
}

/**
 * Loads the quartic `c[at] + c[at + 1] x + … + c[at + 4] x⁴` and its
 * derivatives, for quarticRoots and quarticRootBetween. @hot
 */
export function loadQuartic(c: Float64Array, at: number): void {
  for (let i = 0; i < 5; i += 1) COEF[20 + i] = c[at + i] ?? 0;
  for (let d = 4; d > 0; d -= 1)
    for (let i = 0; i < d; i += 1)
      COEF[5 * (d - 1) + i] = (i + 1) * coef(5 * d + i + 1);
}

/**
 * How many roots the loaded quartic crosses zero at in [lo, hi], each
 * derivative's roots found first; quarticRoot reads them in ascending
 * order. @hot
 */
export function quarticRoots(lo: number, hi: number): number {
  SPAN[0] = lo;
  SPAN[1] = hi;
  let turns = 0;
  for (let d = 1; d <= 4; d += 1) turns = rootsAt(d, turns);
  return turns;
}

/** Root `k` of the last quarticRoots, counting from the lowest. @hot */
export function quarticRoot(k: number): number {
  return rootIn(16 + k);
}

/**
 * The loaded quartic's root between a and b, where its values differ in
 * sign; a when they do not. @hot
 */
export function quarticRootBetween(a: number, b: number): number {
  return settle(4, a, b);
}
