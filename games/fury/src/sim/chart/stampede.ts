import { realmAt, WAVES } from '../content/realms';
import { enlist } from '../combat/scripts';
import { rampage } from '../combat/slay';
import { nextBeat } from '../combat/paths';
import { RAMPAGE_TIME, RUSH_STOPS, SPAWN, STEP, STRIKE } from '../tuning';
import type { Enemy, FuryState, Note, Side } from '../types/types';

// Let both the juggling lane and the next visitor keep their approach.
function blocked(n: Note, side: Side, at: number) {
  if (n.side !== side) return false;
  if (n.kind === 'pinata' || n.kind === 'vip') return true;
  return Math.abs(n.at - at) < 0.24 - 1e-8;
}

function clearApproach(s: FuryState, side: Side, at: number) {
  for (const n of s.chart) {
    if (n.at - at > 1 + 1e-8) continue;
    if (blocked(n, side, at)) return false;
  }
  return true;
}

// An airborne bank can turn again on the landing kick.
function reserves(e: Enemy, side: Side, at: number) {
  if (e.kind === 'pinata' && e.path.type === 'arc') return true;
  if (e.crossed || e.side !== side) return false;
  return e.wait || blocked(e, side, at);
}

function room(s: FuryState, side: Side, at: number) {
  let active = 0;
  for (const e of s.enemies) {
    if (reserves(e, side, at)) return false;
    if (!e.crossed && e.side === side) active++;
  }
  return active < 3 && clearApproach(s, side, at);
}

// The sprint can pass a slow walker. Keep their silhouettes distinct.
function localFace(s: FuryState, side: Side, pair: number) {
  const cast = realmAt(s.route, s.stop).cast.grunt;
  const ticket = (pair + (side === 1 ? 2 : 0) + s.seed) >>> 0;
  for (let i = 0; i < cast.length; i++) {
    const actor = cast[(ticket + i) % cast.length];
    if (!s.enemies.some((e) => e.side === side && e.actor === actor))
      return actor;
  }
  return undefined;
}

function march(s: FuryState, side: Side, at: number, pair: number) {
  if (!room(s, side, at)) return;
  const actor = localFace(s, side, pair);
  if (!actor) return;
  enlist(s, {
    parade: true,
    at,
    side,
    actor,
    v: (SPAWN - STRIKE) / (at - s.time),
    kind: 'grunt',
    hp: 1,
    wait: false,
    cloak: false,
    flips: 0,
    ammo: 0,
    next: 0,
    owner: 0,
    crossed: false,
    count: 0,
    size: 1,
    path: { type: 'march' },
  });
}

function opening(s: FuryState) {
  if (s.phase === 'wave') return true;
  if (s.phase === 'lull') return s.wave < WAVES;
  if (s.phase !== 'boss') return false;
  for (const e of s.enemies) if (e.kind === 'boss' && e.count > 0) return true;
  return false;
}

// Honey extends the number of entries without rewinding the first pair.
// Keep the phase in beats until the press tick. Rounding a single interval
// would put the last pair of a long spree half a beat out on some tracks.
function pulse(s: FuryState) {
  const base = RAMPAGE_TIME * s.mods.furyTime;
  const age =
    Math.round((s.time - s.meter.until + s.meter.stretch + base) / STEP) - 1;
  const beats = s.stop < 3 ? 0.5 : s.stop < 5 ? 0.75 : 1;
  const interval = (s.grid.beat / STEP) * beats;
  const index = Math.round(age / interval);
  return age === Math.round(index * interval) ? index : -1;
}

/** Keep early Rampages busy with the local cast without extending a wave. */
export function callStampede(s: FuryState) {
  if (s.stop >= RUSH_STOPS || !rampage(s)) return;
  const index = pulse(s);
  if (index < 0 || !opening(s)) return;
  const at = nextBeat(s.grid, s.time + 0.78, 4);
  // Allow a quarter second past the beat to reach Buttercup, plus a margin.
  if (s.meter.until - at < 0.5 - 1e-8) return;
  const side = index % 2 === 0 ? -1 : 1;
  march(s, side, at, Math.floor(index / 2));
  if (index === 0) march(s, 1, at, -1);
}
