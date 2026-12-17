/**
 * How far a pair folds to reach a distance. In the first bone's axes before
 * its rotation, the second bone sits at offset c and reaches u from there;
 * folding turns u about c, on the bend's side, from straight (along c) to
 * folded (against it), and the reach is |K (c + u)|, K being the first
 * bone's scale and shear. Under a uniform scale the reach falls steadily
 * from straight to folded, but an uneven one can reach past straight part
 * way, or come closer than folded, so the solve first finds the longest and
 * shortest reach (at either end or where the reach's slope is zero), then
 * the fold between those two that reaches the distance, the one nearest the
 * longest when several do. A fold ψ is searched as τ = tan(ψ / 2), which
 * makes the squared reach a quartic over (1 + τ²)², so every search is for
 * a quartic's root and needs no trigonometry.
 */

import {
  loadQuartic,
  quarticRoot,
  quarticRootBetween,
  quarticRoots,
} from './roots.ts';
import { read } from './turn.ts';

/**
 * foldAt's arguments and answer, passed in this array so that calling it
 * boxes no number: K's ka, kb and kd, the offset's cx and cy, the reach l2,
 * the side (1 or -1) and the squared distance dd, then the fold it writes.
 */
export const FOLD = new Float64Array(9);
/**
 * The squared reach's numerator, a quartic in τ, lowest power first: from 0
 * for τ = tan(ψ / 2) on the half turn from straight to square, from 5 for
 * τ = tan((π - ψ) / 2) on the half from folded to square.
 */
const REACH = new Float64Array(10);
/** The quartic the next root search runs on. */
const QUARTIC = new Float64Array(5);
/** The folds where the reach may be longest or shortest, from straight to folded. */
const TURN_FOLD = new Float64Array(12);
/** The squared reach at each of TURN_FOLD. */
const TURN_REACH = new Float64Array(12);

/**
 * Writes into REACH from `at` the numerator of |M (lc + l2 cos ψ, l2 sin ψ)|²
 * as a quartic in τ, where cos ψ = half (1 - τ²) / (1 + τ²) and
 * sin ψ = 2τ / (1 + τ²): half 1 for the half turn from straight, -1 for
 * the one from folded. @hot
 */
function reachQuartic(
  m11: number,
  m12: number,
  m21: number,
  m22: number,
  lc: number,
  l2: number,
  half: number,
  at: number,
): void {
  const square = lc - half * l2;
  const flat = lc + half * l2;
  const x2 = m11 * square;
  const x1 = m12 * 2 * l2;
  const x0 = m11 * flat;
  const y2 = m21 * square;
  const y1 = m22 * 2 * l2;
  const y0 = m21 * flat;
  REACH[at] = x0 * x0 + y0 * y0;
  REACH[at + 1] = 2 * (x1 * x0 + y1 * y0);
  REACH[at + 2] = x1 * x1 + y1 * y1 + 2 * (x2 * x0 + y2 * y0);
  REACH[at + 3] = 2 * (x2 * x1 + y2 * y1);
  REACH[at + 4] = x2 * x2 + y2 * y2;
}

/**
 * Fills REACH from FOLD: M is K in axes along c, its second column turned
 * to the bend's side. @hot
 */
function loadReach(): void {
  const ka = read(FOLD, 0);
  const kb = read(FOLD, 1);
  const kd = read(FOLD, 2);
  const cx = read(FOLD, 3);
  const cy = read(FOLD, 4);
  const l2 = read(FOLD, 5);
  const side = read(FOLD, 6);
  const lc = Math.sqrt(cx * cx + cy * cy);
  const m11 = (ka * cx) / lc;
  const m21 = (kb * cx + kd * cy) / lc;
  const m12 = (-ka * cy * side) / lc;
  const m22 = ((kd * cx - kb * cy) * side) / lc;
  reachQuartic(m11, m12, m21, m22, lc, l2, 1, 0);
  reachQuartic(m11, m12, m21, m22, lc, l2, -1, 5);
}

/** The squared reach at τ on the half turn whose quartic is at `at`. @hot */
function squaredReach(at: number, tau: number): number {
  const q = 1 + tau * tau;
  let value = read(REACH, at + 4);
  for (let i = 3; i >= 0; i -= 1) value = value * tau + read(REACH, at + i);
  return value / (q * q);
}

/**
 * Loads the numerator of the squared reach's slope in τ, W' (1 + τ²) - 4τ W
 * for the quartic W at `at`, whose fifth powers cancel. @hot
 */
function loadSlope(at: number): void {
  const w0 = read(REACH, at);
  const w1 = read(REACH, at + 1);
  const w2 = read(REACH, at + 2);
  const w3 = read(REACH, at + 3);
  QUARTIC[0] = w1;
  QUARTIC[1] = 2 * w2 - 4 * w0;
  QUARTIC[2] = 3 * w3 - 3 * w1;
  QUARTIC[3] = 4 * read(REACH, at + 4) - 2 * w2;
  QUARTIC[4] = -w3;
  loadQuartic(QUARTIC, 0);
}

/** Records fold h, with squared reach `reach`, as turn `n`; returns n + 1. @hot */
function addTurn(n: number, h: number, reach: number): number {
  TURN_FOLD[n] = h;
  TURN_REACH[n] = reach;
  return n + 1;
}

/**
 * Records, from turn `n`, where the reach's slope is zero inside the half
 * turn at `at`, in order from straight to folded; returns the next turn. @hot
 */
function addSlopeZeros(at: number, n: number): number {
  loadSlope(at);
  const count = quarticRoots(0, 1);
  let next = n;
  for (let k = 0; k < count; k += 1) {
    const tau = quarticRoot(at === 0 ? k : count - 1 - k);
    next = addTurn(next, at === 0 ? tau : 2 - tau, squaredReach(at, tau));
  }
  return next;
}

/** Records every turn from straight to folded and returns how many. @hot */
function addTurns(): number {
  let n = addTurn(0, 0, read(REACH, 0));
  n = addSlopeZeros(0, n);
  n = addTurn(n, 1, squaredReach(0, 1));
  n = addSlopeZeros(5, n);
  return addTurn(n, 2, read(REACH, 5));
}

/** The first of turns 0 to n - 1 with the longest (sign 1) or shortest (sign -1) reach. @hot */
function extreme(n: number, sign: number): number {
  let best = 0;
  for (let i = 1; i < n; i += 1)
    if (sign * read(TURN_REACH, i) > sign * read(TURN_REACH, best)) best = i;
  return best;
}

/**
 * Writes into FOLD the fold that reaches dd on the way from turn `from`,
 * which reaches further, to turn `to`, which falls short: the root in the
 * first span between turns that crosses dd, where the reach is
 * monotone. @hot
 */
function foldBetween(from: number, to: number): void {
  const dd = read(FOLD, 7);
  const step = to > from ? 1 : -1;
  let i = from;
  while (i + step !== to && read(TURN_REACH, i + step) > dd) i += step;
  const a = Math.min(read(TURN_FOLD, i), read(TURN_FOLD, i + step));
  const b = Math.max(read(TURN_FOLD, i), read(TURN_FOLD, i + step));
  const at = b > 1 ? 5 : 0;
  QUARTIC[0] = read(REACH, at) - dd;
  QUARTIC[1] = read(REACH, at + 1);
  QUARTIC[2] = read(REACH, at + 2) - 2 * dd;
  QUARTIC[3] = read(REACH, at + 3);
  QUARTIC[4] = read(REACH, at + 4) - dd;
  loadQuartic(QUARTIC, 0);
  FOLD[8] =
    at === 0 ? quarticRootBetween(a, b) : 2 - quarticRootBetween(2 - b, 2 - a);
}

/**
 * Writes into FOLD the fold that reaches squared distance dd, as a
 * coordinate h from 0 (straight) through 1 (square) to 2 (folded):
 * τ = tan(ψ / 2) on the first half turn, 2 - tan((π - ψ) / 2) on the
 * second. Past the longest reach it is the fold of the longest, inside the
 * shortest the fold of the shortest. c = (cx, cy) must have a length and
 * K = [ka 0; kb kd] must not be collapsed. @hot
 */
export function foldAt(): void {
  loadReach();
  const n = addTurns();
  const longest = extreme(n, 1);
  const shortest = extreme(n, -1);
  const dd = read(FOLD, 7);
  if (dd >= read(TURN_REACH, longest)) FOLD[8] = read(TURN_FOLD, longest);
  else if (dd <= read(TURN_REACH, shortest))
    FOLD[8] = read(TURN_FOLD, shortest);
  else foldBetween(longest, shortest);
}
