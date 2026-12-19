import type { EnemyPlacement } from './paths';
import { rampage } from './slay';
import { RIDERS_FROM } from '../chart/riders';
import { overtime } from '../content/realms';
import { STEP, STRIKE, SWEET } from '../tuning';
import type { Enemy, FuryState, Side } from '../types/types';

/** Stop where tin hats start watching the last miss on their own side. */
export const TIN_GUARD_FROM = 24;

const SCUFF = 0.32;

/** From level 28 the last round in each boss's opening volley wears the tin hat. */
export function openingHelmet(stop: number, boss: Enemy) {
  // The first pitch increments count before handing the round to the flight path.
  return (
    stop >= 27 && boss.kind === 'boss' && boss.count <= 1 && boss.ammo === 1
  );
}

// The boss can lower its head on a charge without gaining a last armour plate.
function canBrace(stop: number, e: Enemy) {
  if (e.kind === 'boss') return stop >= 29 && e.path.type === 'lunge';
  return stop >= TIN_GUARD_FROM && e.hard;
}

/** The third circuit teaches the pause over four stops. Recovery comes sooner on Again. */
function tinRecoveryTicks(s: FuryState) {
  const opening = Math.ceil(SCUFF / STEP);
  const rise = (s.stop - TIN_GUARD_FROM) * 4;
  const span = overtime(s.route, s.stop) ? 42 : Math.min(54, opening + rise);
  return span - Math.min(4, s.checkpoint.tries) * 6;
}

/** One contact clock and one reusable position for both hoof pads. */
export interface KickPreview extends EnemyPlacement {
  at: number;
  special: boolean;
  rank: number;
  targetD: number;
}

/** Tin hats brace after a miss. The same hoof can still kick an unarmoured target. */
export function tinGuard(s: FuryState, e: Enemy, press?: KickPreview) {
  if (!canBrace(s.stop, e)) return null;
  if (s.phase !== 'wave' && s.phase !== 'boss') return null;
  const at = press?.at ?? s.time;
  if ((press?.special ?? s.meter.special) || rampage(s, at)) return null;
  const until = s.pony.scuffedUntil?.[e.side];
  if (until === undefined) return 'open';
  // Recover on the same tick even after a long campaign clock has accumulated roundoff.
  const age = Math.round((at - (until - SCUFF)) / STEP);
  return age < tinRecoveryTicks(s) ? 'braced' : 'open';
}

/** Mark just this hoof, keeping the other lane open for an immediate drive. */
export function scuff(s: FuryState, side: Side) {
  if (s.stop < RIDERS_FROM) return;
  const tired = (s.pony.scuffedUntil ??= {});
  tired[side] = s.time + SCUFF;
}

/** A learned command leaves the next draw and its Dung Fu bonuses untouched. */
export function dungStance(s: FuryState) {
  const move = s.meter.special;
  return move?.id === 'dung' && !move.footwork ? move : undefined;
}

/** The sweet spot still counts during a move that makes every tap PERFECT. */
export function planted(s: FuryState, e: Enemy, press?: KickPreview) {
  const at = press?.at ?? s.time;
  if (s.stop < RIDERS_FROM || at < (s.pony.scuffedUntil?.[e.side] ?? 0))
    return false;
  if (e.kind === 'pinata' && e.path.type === 'arc')
    return at - e.path.at >= e.path.span * 0.9;
  return (
    Math.abs((press?.targetD ?? e.d) - STRIKE) <=
    (SWEET - STRIKE) * s.mods.sweet
  );
}

/** Each leg of the tour teaches Buttercup to carry a body through one more attacker. */
export function followThrough(stop: number) {
  return Math.min(5, 1 + Math.floor(stop / 12));
}

/** The bowling alley already has a shot of its own. */
export function canRebound(e: Enemy) {
  return (
    (e.kind === 'shot' || e.kind === 'pinata') &&
    e.actor !== 'gutterBall' &&
    e.actor !== 'pulletPin'
  );
}

/**
 * A return or a juggled prize rolls a shock wave through the queue.
 * Keeping its own ticket lets the original bank land for another tap.
 */
export function sendWake(s: FuryState, e: Enemy) {
  if (!canRebound(e) || !planted(s, e)) return;
  const power = followThrough(s.stop);
  s.missiles.push({
    uid: ++s.uid,
    kind: 'drive',
    actor: e.actor,
    side: e.side,
    d: e.d - 1,
    end: e.d + 166 + power * 27,
    pierce: power + 1,
    chain: 1,
    big: true,
    bounced: true,
    cause: 'return',
  });
}
