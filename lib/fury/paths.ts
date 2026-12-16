import { STRIKE } from './tuning';
import type { Enemy, Grid, Side } from './types';

/** Seconds a runner spends sprinting before it arrives. */
export const DASH_TIME = 0.62;
/** Seconds a flyer spends diving out of its hover. */
export const SWOOP_TIME = 0.6;
/** Seconds a late boss's lunge takes from its perch to the strike point. */
export const LUNGE_TIME = 0.45;

/** Lunge time of the boss at a route stop: the early ones are slower. */
export function lungeSpan(stop: number) {
  return LUNGE_TIME + Math.max(0, 0.24 - stop * 0.08);
}
/** Seconds a knocked-back attacker slides before it resumes its path. */
const SHOVE_TIME = 0.18;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The first beat of the grid at or after `time`. */
export function nextBeat(grid: Grid, time: number, division = 1) {
  const unit = grid.beat / division;
  return grid.zero + Math.ceil((time - grid.zero) / unit - 1e-6) * unit;
}

/** Share of its speed an attacker keeps once past the strike point. */
const LATE = 0.3;
/**
 * Fastest anyone covers the last step from the strike point to the pony, so
 * a tap a tenth of a second late still lands however fast they came in.
 */
const CREEP = 230;

/** Distance `tau` seconds past the beat (`tau` is negative) for a late arrival. */
function overrun(v: number, share: number, tau: number) {
  return STRIKE + Math.min(CREEP, v * share) * tau;
}

function dashDistance(v: number, tau: number) {
  if (tau < 0) return overrun(v, LATE, tau);
  if (tau <= DASH_TIME) return STRIKE + v * tau;
  return STRIKE + v * DASH_TIME + v * 0.28 * (tau - DASH_TIME);
}

function swoopDistance(v: number, tau: number) {
  if (tau < 0) return overrun(v, LATE, tau);
  if (tau <= SWOOP_TIME) return STRIKE + v * tau;
  return STRIKE + v * SWOOP_TIME + v * 0.2 * (tau - SWOOP_TIME);
}

function swoopHeight(tau: number) {
  const dive = clamp01(tau / SWOOP_TIME);
  return 44 + 150 * dive * dive * (3 - 2 * dive);
}

function lungeDistance(perch: number, span: number, v: number, tau: number) {
  if (tau >= span) return perch;
  if (tau < 0) return overrun(v, LATE, tau);
  return STRIKE + (perch - STRIKE) * (tau / span);
}

function lobHeight(span: number, apex: number, tau: number) {
  const s = clamp01(1 - tau / span);
  return 36 + apex * 4 * s * (1 - s);
}

/** Distance along the attacker's own path, before any knockback slide. */
function pathDistance(e: Enemy, time: number) {
  const tau = e.at - time;
  const path = e.path;
  if (path.type === 'dash') return dashDistance(e.v, tau);
  if (path.type === 'swoop') return swoopDistance(e.v, tau);
  if (path.type === 'hold') return path.d;
  if (path.type === 'lunge') return lungeDistance(path.d, path.span, e.v, tau);
  if (tau < 0 && e.kind !== 'vip') return overrun(e.v, 0.6, tau);
  return STRIKE + e.v * tau;
}

function pathHeight(e: Enemy, time: number) {
  const tau = e.at - time;
  if (e.path.type === 'swoop') return swoopHeight(tau);
  if (e.path.type === 'lob') return lobHeight(e.path.span, e.path.apex, tau);
  return 0;
}

function shoved(e: Enemy, time: number, d: number) {
  if (!e.shove) return d;
  const k = clamp01((time - e.shove.at) / SHOVE_TIME);
  if (k >= 1) {
    e.shove = null;
    return d;
  }
  const ease = 1 - (1 - k) * (1 - k);
  return e.shove.from + (d - e.shove.from) * ease;
}

/** Follows a flip over the pony; lands marching in from the far side. */
function placeArc(e: Enemy, time: number) {
  if (e.path.type !== 'arc') return;
  const { at, from, to, span, apex } = e.path;
  const s = clamp01((time - at) / span);
  e.x = from + (to - from) * s;
  e.y = apex * 4 * s * (1 - s);
  e.d = Math.abs(e.x);
  if (e.x !== 0) e.side = e.x < 0 ? -1 : 1;
  if (s < 1) return;
  if (e.kind === 'boss') {
    e.path = { type: 'hold', d: Math.abs(to) };
    return;
  }
  e.path = { type: 'march' };
  e.at = time + (Math.abs(to) - STRIKE) / e.v;
}

/**
 * Refreshes an attacker's position for `time`. A marching distance below zero
 * means it has walked past the pony, which only a spared VIP ever does.
 */
export function placeEnemy(e: Enemy, time: number) {
  if (e.wait && time > e.at && e.path.type === 'march') e.at = time;
  if (e.path.type === 'arc') {
    placeArc(e, time);
    return;
  }
  const along = shoved(e, time, pathDistance(e, time));
  e.x = e.side * along;
  e.d = Math.abs(along);
  e.y = pathHeight(e, time);
}

/** Sends an attacker over the pony to land `land` units out on the far side. */
export function flipOver(e: Enemy, time: number, span: number, land: number) {
  const far: Side = e.side === 1 ? -1 : 1;
  e.path = {
    type: 'arc',
    at: time,
    from: e.x,
    to: far * land,
    span,
    apex: 250,
  };
  e.shove = null;
}

/** Sends a boss back to its perch from wherever its lunge ended. */
export function retreat(e: Enemy, time: number, perch: number) {
  e.shove = { from: e.d, at: time };
  e.path = { type: 'hold', d: perch };
}

/** Slides an attacker back from where it stands and gives it a new arrival. */
export function knockBack(e: Enemy, time: number, at: number) {
  e.shove = { from: e.d, at: time };
  e.at = at;
}
