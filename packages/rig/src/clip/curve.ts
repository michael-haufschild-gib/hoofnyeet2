/**
 * Reading a timeline at a time: the key in force, how far it has eased
 * toward the next one by its curve, and the value between them. Before the
 * first key a timeline holds the first key's value, after the last key the
 * last one's. Built from + - * / and Math.round, so every engine gets the
 * same bits.
 */

import { CURVE_CODE, type KeyTable } from '../rig.ts';

/** Halvings of a bezier's parameter: 40 pin it within 2^-40. */
const BISECTIONS = 40;

/** The largest value of one tint byte (red, green, blue or alpha). */
const BYTE = 255;

/** The index of the last key at or before `t`; 0 before the first key. @hot */
export function keyAt(times: Float64Array, t: number): number {
  let lo = 0;
  let hi = times.length - 1;
  if (hi <= 0 || t < (times[0] ?? 0)) return 0;
  if (t >= (times[hi] ?? 0)) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if ((times[mid] ?? 0) <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * A cubic bezier coordinate from 0 to 1 with handles p1 and p2, at
 * parameter s. @hot
 */
function cubic(p1: number, p2: number, s: number): number {
  const r = 1 - s;
  return 3 * r * s * (r * p1 + s * p2) + s * s * s;
}

/**
 * The bezier curve with handles at handles[o..o+3] (x1 y1 x2 y2), read at
 * time fraction u: the parameter where x reaches u, found by bisection
 * since x rises from 0 to 1, then y there. @hot
 */
function bezierAt(handles: Float64Array, o: number, u: number): number {
  const x1 = handles[o] ?? 0;
  const x2 = handles[o + 2] ?? 1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < BISECTIONS; i += 1) {
    const s = (lo + hi) * 0.5;
    if (cubic(x1, x2, s) < u) lo = s;
    else hi = s;
  }
  return cubic(handles[o + 1] ?? 0, handles[o + 3] ?? 1, (lo + hi) * 0.5);
}

/**
 * How far key `k` has eased toward key k + 1 at `t`: 0 at the key, 1 at
 * the next, along the key's curve; 0 for a stepped key, before the key or
 * past the last key. @hot
 */
export function easedAt(table: KeyTable, k: number, t: number): number {
  const t0 = table.times[k] ?? 0;
  const t1 = table.times[k + 1];
  if (t1 === undefined || t <= t0) return 0;
  const curve = table.curves[k];
  if (curve === CURVE_CODE.stepped) return 0;
  const u = Math.min((t - t0) / (t1 - t0), 1);
  return curve === CURVE_CODE.bezier ? bezierAt(table.handles, k * 4, u) : u;
}

/** A numeric timeline's value at `t`. @hot */
export function numberAt(table: KeyTable, t: number): number {
  const k = keyAt(table.times, t);
  const v = table.values[k] ?? 0;
  return v + ((table.values[k + 1] ?? v) - v) * easedAt(table, k, t);
}

/** Byte `shift` of tint `a` moved `k` of the way to tint `b`'s, rounded and kept in 0..255. @hot */
function mixByte(a: number, b: number, shift: number, k: number): number {
  const from = (a >>> shift) & BYTE;
  const to = (b >>> shift) & BYTE;
  return Math.min(Math.max(Math.round(from + (to - from) * k), 0), BYTE);
}

/**
 * Tint `a` moved `k` of the way to tint `b` (both 0xRRGGBBAA), each of
 * red, green, blue and alpha separately, rounded to whole bytes. The result
 * has the tint's bits as a signed 32-bit integer, which a Uint32Array
 * stores unchanged and Node keeps unboxed. @hot
 */
export function mixRgba(a: number, b: number, k: number): number {
  if (k === 0) return a | 0;
  return (
    (mixByte(a, b, 24, k) << 24) |
    (mixByte(a, b, 16, k) << 16) |
    (mixByte(a, b, 8, k) << 8) |
    mixByte(a, b, 0, k)
  );
}

/** A tint timeline's value at `t`, as mixRgba gives it. @hot */
export function rgbaAt(table: KeyTable, t: number): number {
  const k = keyAt(table.times, t);
  const v = table.values[k] ?? 0;
  return mixRgba(v, table.values[k + 1] ?? v, easedAt(table, k, t));
}

/** A discrete timeline's value at `t`: the last key's at or before it. @hot */
export function stepAt(table: KeyTable, t: number): number {
  return table.values[keyAt(table.times, t)] ?? -1;
}
