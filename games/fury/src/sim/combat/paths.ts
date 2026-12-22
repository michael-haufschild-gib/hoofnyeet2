import type { Lob, ThrowArc } from '../types/lob';
import {
  beforeDeadline,
  CONTACT,
  CONTACT_EDGE,
  REACH,
  SPAWN,
  STEP,
  STRIKE,
  WHIFF_LOCK,
} from '../tuning';
import type { Enemy, EnemyKind, Grid, Side } from '../types/types';

/** Seconds a runner spends sprinting before it arrives. */
export const DASH_TIME = 0.62;
/** Seconds a flyer spends diving out of its hover. */
export const SWOOP_TIME = 0.6;
/** Share of its speed a runner ambles in at before it sprints. */
const AMBLE = 0.28;
/** Share of its speed a flyer drifts in at before it dives. */
const DRIFT = 0.2;
/** Seconds a late boss's lunge takes from its perch to the strike point. */
export const LUNGE_TIME = 0.45;

/** Lunge time of the boss at a route stop: the early ones are slower. */
export function lungeSpan(stop: number) {
  return LUNGE_TIME + Math.max(0, 0.24 - stop * 0.08);
}

/** How a charted attacker walks in: runners sprint and flyers dive at the end. */
export type Approach = 'march' | 'dash' | 'swoop';

/** The approach of a charted attacker of `kind`. */
export function approachOf(kind: EnemyKind): Approach {
  if (kind === 'runner') return 'dash';
  if (kind === 'flyer') return 'swoop';
  return 'march';
}

/** Seconds to cover `gap` at `share` of `v`, the last `burst` of them at `v`. */
function burstLead(v: number, gap: number, burst: number, share: number) {
  const sprint = v * burst;
  return gap <= sprint ? gap / v : burst + (gap - sprint) / (v * share);
}

/**
 * Seconds before its beat that an attacker on `approach` at `v` stands `gap`
 * farther out than where it stops: the inverse of its path, so an attacker
 * that enters this long ahead enters exactly that far out.
 */
export function leadTime(approach: Approach, v: number, gap: number) {
  if (approach === 'dash') return burstLead(v, gap, DASH_TIME, AMBLE);
  if (approach === 'swoop') return burstLead(v, gap, SWOOP_TIME, DRIFT);
  return gap / v;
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
 * A thumb needs a quarter second to answer a lit pad. Give it that time
 * on the final 24 units after the beat, with no advance hit on the way in.
 */
const CREEP = 90;

/** Distance `tau` seconds past the beat (`tau` is negative) for a late arrival. */
function overrun(v: number, share: number, tau: number) {
  return STRIKE + Math.min(CREEP, v * share) * tau;
}

/**
 * Speed of a runner or flyer before its last `burst` seconds: `share` of
 * its own, or, hurried in `lead` before its beat, what covers the way in
 * from SPAWN in that time.
 */
function slowPace(e: Enemy, burst: number, share: number) {
  if (e.lead === undefined) return e.v * share;
  return (SPAWN - STRIKE - e.v * burst) / (e.lead - burst);
}

function burstDistance(e: Enemy, tau: number, burst: number, share: number) {
  if (tau < 0) return overrun(e.v, LATE, tau);
  if (tau <= burst) return STRIKE + e.v * tau;
  return STRIKE + e.v * burst + slowPace(e, burst, share) * (tau - burst);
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

/** A pop climbs out of the slot first. A slung round accelerates as its cord unwinds. */
function lobDistance(path: Lob, v: number, tau: number) {
  const t = clamp01(1 - tau / path.span);
  let rest = 1 - t;
  if (path.flight === 'pop') rest = 1 - t * t;
  if (path.flight === 'sling') rest *= 1 + 0.65 * t * (1 - 2 * t);
  if (path.flight === 'glide') rest *= 1 - 0.5 * t;
  return STRIKE + v * path.span * rest;
}

function bounce(from: number, to: number, rise: number, t: number) {
  return from * (1 - t) + to * t + 4 * rise * t * (1 - t);
}

/** Each impact spends some of the spring. The final hop still reaches the hoof. */
function ricochet(from: number, rise: number, t: number) {
  if (t < 0.32) return bounce(from, 0, rise, t / 0.32);
  if (t < 0.63) return bounce(0, 0, rise * 0.75, (t - 0.32) / 0.31);
  if (t < 0.85) return bounce(0, 0, rise * 0.44, (t - 0.63) / 0.22);
  return bounce(0, 36, rise * 0.19, (t - 0.85) / 0.15);
}

function pitchHeight(path: Lob, from: number, t: number) {
  const rise = path.apex;
  switch (path.flight) {
    case 'roll': {
      const fall = Math.min(1, t / 0.24);
      if (t < 0.7) return from * (1 - fall * fall);
      return bounce(0, 36, rise, (t - 0.7) / 0.3);
    }
    case 'ricochet':
      return ricochet(from, rise, t);
    case 'sling': {
      const tail = Math.max(0, 1 - t / 0.27);
      if (t < 0.27) return 15 + (from - 15) * tail * tail;
      return bounce(15, 36, rise, (t - 0.27) / 0.73);
    }
    case 'plunge': {
      const fall = t / 0.68;
      if (fall < 1) return bounce(from, 0, rise, fall * fall);
      return bounce(0, 36, rise, (t - 0.68) / 0.32);
    }
    case 'glide':
      return bounce(from, 36, rise, t * t);
    default:
      return bounce(from, 36, rise, t);
  }
}

function lobHeight(path: Lob, tau: number) {
  const t = clamp01(1 - tau / path.span);
  const from = path.height ?? 36;
  if (path.flight) return pitchHeight(path, from, t);
  if (!path.skip)
    return 36 + (from - 36) * (1 - t) + path.apex * 4 * t * (1 - t);
  // A skipping round kisses the lane, then bounces up to hoof height.
  const first = t < 0.58;
  const f = first ? t / 0.58 : (t - 0.58) / 0.42;
  const base = first ? from * (1 - f) : 36 * f;
  return base + path.apex * (first ? 4 : 2.25) * f * (1 - f);
}

/**
 * Seconds until the attacker's beat at `time`, negative once it is late. A
 * waiting tutorial attacker stands on its beat until it is kicked.
 */
function beatIn(e: Enemy, time: number) {
  if (e.wait && time > e.at && e.path.type === 'march') return 0;
  return e.at - time;
}

/** Distance along the attacker's own path, before any knockback slide. */
function pathDistance(e: Enemy, tau: number) {
  const path = e.path;
  if (path.type === 'dash') return burstDistance(e, tau, DASH_TIME, AMBLE);
  if (path.type === 'swoop') return burstDistance(e, tau, SWOOP_TIME, DRIFT);
  if (path.type === 'hold') return path.d;
  if (path.type === 'lunge') return lungeDistance(path.d, path.span, e.v, tau);
  if (tau < 0 && e.kind !== 'vip') return overrun(e.v, 0.6, tau);
  if (path.type === 'lob' && path.flight) return lobDistance(path, e.v, tau);
  return STRIKE + e.v * tau;
}

/** Project the last part of an approach through a hoof's recovery, leaving airborne actors alone. */
export function reachesDuringLock(e: Enemy, until: number) {
  if (e.path.type === 'arc' || e.path.type === 'hold' || e.at >= until)
    return false;
  if (e.shove && shoveDone(e.shove, until) < 1) return false;
  return pathDistance(e, beatIn(e, until)) <= CONTACT_EDGE;
}

/** The ground falls away under a booked marcher without moving its arrival. */
function rideHeight(d: number) {
  if (d >= 440 || d <= 205) return 0;
  const progress = d > 275 ? (440 - d) / 165 : (d - 205) / 70;
  return 165 * progress * (2 - progress);
}

function pathHeight(e: Enemy, tau: number, d: number) {
  if (e.lift) return rideHeight(d);
  if (e.path.type === 'swoop') return swoopHeight(tau);
  if (e.path.type === 'lob') return lobHeight(e.path, tau);
  return 0;
}

/** Share of a knockback slide done at `time`; 1 once it is over. */
export function shoveDone(shove: { at: number; span?: number }, time: number) {
  return clamp01((time - shove.at) / (shove.span ?? SHOVE_TIME));
}

/** A scheduled catch or landing keeps the same tick after a long trip or Continue. @hot */
export function arcReached(path: ThrowArc, time: number, mark: number) {
  return !beforeDeadline(time, path.at + path.span * mark);
}

/** The rise and fall of a parabola take time proportional to the square
 * roots of their heights. Re-kicking in midair shortens just the ascent. */
function arcHeight(path: ThrowArc, t: number) {
  if (!path.fromY) return path.apex * 4 * t * (1 - t);
  const up = Math.sqrt(Math.max(0, path.apex - path.fromY));
  const span = up + Math.sqrt(path.apex);
  return (1 - t) * (path.fromY + span * span * t);
}

function shoved(e: Enemy, time: number, d: number) {
  if (!e.shove) return d;
  const k = shoveDone(e.shove, time);
  if (k >= 1) return d;
  const ease = 1 - (1 - k) * (1 - k);
  return e.shove.from + (d - e.shove.from) * ease;
}

/** Where an attacker stands: what sampleEnemy writes. */
export interface EnemyPlacement {
  x: number;
  y: number;
  d: number;
  /** The side it is on; a flip changes it on the way over the pony. */
  side: Side;
}

/**
 * Writes into `out` where `e` stands at `time` and returns `out`. It
 * changes nothing in `e` and reads all of `e` before it writes, so `out`
 * may be `e` itself. A marching distance below zero means it has walked
 * past the pony, which only a spared VIP ever does.
 * @hot
 */
export function sampleEnemy(e: Enemy, time: number, out: EnemyPlacement) {
  const path = e.path;
  if (path.type === 'arc') {
    const s = arcReached(path, time, 1)
      ? 1
      : clamp01((time - path.at) / path.span);
    // A headliner flies in fast and hangs where even a phone can see the tell.
    const rest = 1 - s;
    const progress = path.from * path.to > 0 ? 1 - rest * rest * rest : s;
    const x = path.from + (path.to - path.from) * progress;
    const side = x === 0 ? e.side : x < 0 ? -1 : 1;
    out.x = x;
    out.y = arcHeight(path, s);
    out.d = Math.abs(x);
    out.side = side;
    return out;
  }
  const tau = beatIn(e, time);
  const along = shoved(e, time, pathDistance(e, tau));
  const side = e.side;
  out.y = pathHeight(e, tau, along);
  out.x = side * along;
  out.d = Math.abs(along);
  out.side = side;
  return out;
}

/** A flip that has come down: a boss holds its new perch, anyone else marches in. */
function land(e: Enemy, time: number, to: number) {
  if (e.kind === 'boss') {
    e.path = { type: 'hold', d: Math.abs(to) };
    return;
  }
  e.path = { type: 'march' };
  e.at = time + (Math.abs(to) - STRIKE) / e.v;
}

/**
 * Refreshes an attacker for `time`: its position (sampleEnemy), then what
 * the moment settles. A waiting tutorial attacker's beat moves with the
 * clock, a flip that has come down lands, a finished slide is forgotten.
 */
export function placeEnemy(e: Enemy, time: number) {
  if (time > e.born) e.previousD = e.d;
  if (e.wait && time > e.at && e.path.type === 'march') e.at = time;
  sampleEnemy(e, time, e);
  const path = e.path;
  if (path.type === 'arc') {
    if (arcReached(path, time, 1)) land(e, time, path.to);
    return;
  }
  if (e.shove && shoveDone(e.shove, time) >= 1) e.shove = null;
}

/** Sends an attacker over the pony to land `land` units out on the far side. */
export function flipOver(
  e: Enemy,
  time: number,
  span: number,
  land: number,
  apex = 250,
) {
  const far: Side = e.side === 1 ? -1 : 1;
  e.path = {
    type: 'arc',
    at: time,
    from: e.x,
    ...(e.y > 0 ? { fromY: e.y } : {}),
    to: far * land,
    span,
    apex,
  };
  e.shove = null;
}

/** Sends a boss back to its perch from wherever its lunge ended. */
export function retreat(e: Enemy, time: number, perch: number) {
  e.shove = { from: e.d, at: time };
  e.path = { type: 'hold', d: perch };
}

/** Queue-wide shoves can split the bowling lane at their radius or at the edge of spawn. */
export function shoveQueueMember(e: Enemy, time: number, pause: number) {
  if (e.actor === 'gutterBall' || e.actor === 'pulletPin') return;
  if (e.path.type === 'march' || e.path.type === 'dash')
    knockBack(e, time, e.at + pause);
}

/** Slides an attacker back from where it stands and gives it a new arrival. */
export function knockBack(e: Enemy, time: number, at: number) {
  e.shove = { from: e.d, at: time };
  e.at = at;
}

/** The cracked brim buckles long enough for one reply, without giving a later hit a longer shove. */
export function catchBrim(
  e: Enemy,
  time: number,
  ticks: number,
  contested: boolean,
) {
  const approach = (STRIKE - CONTACT) / CREEP;
  // Price the turn from this approach before the second clang moves it.
  // An earlier opening can use the time left on the same defender.
  if (contested) e.brimUntil = e.at + approach + WHIFF_LOCK;
  else if (e.brimUntil !== undefined) delete e.brimUntil;
  // End midway between samples so translating a fight along the clock
  // cannot move the last possible kick. Never bring a later contact forward.
  const span = (ticks - 0.5) * STEP;
  if (!reachesDuringLock(e, time + span)) return;
  e.at = Math.max(e.at, time + span - approach);
  e.shove = { from: e.d, at: time, span };
}

/** Every pitch clears the barrel. A sling or glide can still climb above a high kick after halfway. */
function roundInReach(e: Enemy, time: number) {
  const path = e.path;
  if (path.type !== 'lob') return true;
  const late = path.flight === 'sling' || path.flight === 'glide';
  return !beforeDeadline(time + path.span * (late ? 0.25 : 0.5), e.at);
}

/** The sky kick can reach this far above a grounded target of the same size. */
const KICK_HEIGHT = 100;
/** A lunging boss leads with its nose, slightly ahead of a regular fighter. */
const BOSS_REACH = 135;

// An unhurried march, dash or dive cannot close more than one step at
// full pace. Keep a pixel for the rounded clock and sample every shove.
function farAway(e: Enemy, reach: number) {
  const kind = e.path.type;
  if (kind !== 'march' && kind !== 'dash' && kind !== 'swoop') return false;
  return !e.shove && e.lead === undefined && e.d > reach + e.v * STEP + 1;
}

function contactRange(e: Enemy, at: number, reach: number, stretch: number) {
  const path = e.path;
  if (path.type === 'hold') return 0;
  if (e.kind === 'boss') {
    if (path.type !== 'lunge' || e.at - at > path.span) return 0;
    return BOSS_REACH * reach;
  }
  if (
    path.type === 'arc' &&
    !arcReached(path, at, e.kind === 'pinata' ? 0.8 : 1)
  )
    return 0;
  return roundInReach(e, at) ? REACH * stretch : 0;
}

/** Distance and height at contact, sampling only reachable paths for a pad forecast. */
export function withinReach(
  e: Enemy,
  at: number,
  reach: number,
  raging: boolean,
  next?: EnemyPlacement,
) {
  const stretch = reach * (raging ? 1.5 : 1);
  const range = contactRange(e, at, reach, stretch);
  if (!range || (next && farAway(e, range))) return false;
  const place = next ? sampleEnemy(e, at, next) : e;
  return (
    place.d <= range && (e.kind === 'boss' || place.y <= KICK_HEIGHT * stretch)
  );
}
