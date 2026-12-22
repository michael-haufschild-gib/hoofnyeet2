import {
  arcReached,
  catchBrim,
  knockBack,
  reachesDuringLock,
  withinReach,
  type EnemyPlacement,
} from './paths';
import { bystander, rampage } from './slay';
import { FAN_STOP } from '../types/footwork';
import { RIDERS_FROM } from '../chart/riders';
import { overtime } from '../content/realms';
import { BUFFER, HEAVY_FROM, KICK_LOCK, STEP, STRIKE, SWEET } from '../tuning';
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
function canBrace(s: FuryState, e: Enemy) {
  if (s.phase !== 'wave' && s.phase !== 'boss') return false;
  const stop = s.stop;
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

/** Seconds before the strike that a fighter enters the timing ring. */
export const STRIKE_CUE = 0.9;

// On the final tour every guard remembers a missed kick. Again still shortens
// recovery and gives the player more room to deliver the answering blow.
function keepsGuard(s: FuryState, e: Enemy) {
  if (s.stop >= FAN_STOP) return true;
  if (s.stop < 60 || !e.hard) return false;
  const riders = s.stop < 72 ? 6 : s.stop < 96 ? 5 : 4;
  return (e.riders ?? 0) >= riders;
}

/** Number of taps to clear a braced helmet, including the final kick. @hot */
export function braceHits(s: FuryState, e: Enemy) {
  if (s.stop < HEAVY_FROM || !e.hard || e.dent) return 2;
  if (e.kind === 'boss' || e.kind === 'shot' || e.path.type === 'lob') return 2;
  if (s.stop < 38 && !e.riders && e.maxHp === 1) return 2;
  if (!s.checkpoint.tries || keepsGuard(s, e)) return 3;
  return s.stop >= 60 && s.checkpoint.tries < 4 ? 3 : 2;
}

// A launched projectile only meets ordinary recovery.
function sawMiss(s: FuryState, e: Enemy) {
  if (e.kind === 'shot' || (s.checkpoint.tries && !keepsGuard(s, e)))
    return false;
  const until = s.pony.scuffedUntil?.[e.side];
  const lead = e.path.type === 'lunge' ? e.path.span : STRIKE_CUE;
  // Keep the exact opening tick through clock roundoff.
  const first = Math.max(e.born, e.at - lead);
  return until !== undefined && until >= first + SCUFF - 1e-7;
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
  if (!canBrace(s, e)) return null;
  const at = press?.at ?? s.time;
  if ((press?.special ?? s.meter.special) || rampage(s, at)) return null;
  const until = s.pony.scuffedUntil?.[e.side];
  if (until === undefined || e.rung === until) return 'open';
  if (sawMiss(s, e)) return 'braced';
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

function crowdedHoof(s: FuryState, e: Enemy) {
  for (const other of s.enemies) {
    if (other === e || other.side !== e.side || other.crossed) continue;
    if (other.hp <= 0 || bystander(other)) continue;
    if (withinReach(other, s.time, s.mods.reach, false)) return true;
  }
  return false;
}

// The dent records a swing on this side. The last committed swing can only
// be on the far side if Buttercup turned away during that same exchange.
function contestedReturn(s: FuryState, e: Enemy) {
  if (s.stop < 36 || s.stop >= 48) return false;
  const last = s.pony.lastKick;
  if (last.at === s.time || last.side === e.side) return false;
  return last.grade !== 'whiff' || crowdedHoof(s, e);
}

/** A committed hoof gets its normal recovery and buffer to finish the open helmet. */
export const BRIM_FOLLOW = Math.round((KICK_LOCK + BUFFER) / STEP) * STEP;

// A crack must not push a safe rebound past the end of earned cover.
function coveredApproach(s: FuryState, e: Enemy, reply: number) {
  const guard = s.meter.guard;
  const end = guard
    ? Math.max(guard.untilTick, s.meter.protectedUntil ?? 0)
    : 0;
  const mercy = Math.ceil(s.pony.invuln / STEP - 1e-6);
  const last = Math.max(mercy, end) - 1;
  return (
    last >= s.step && last < s.step + reply && reachesDuringLock(e, last * STEP)
  );
}

/** A dent stays on the same ticket. Only the last clang opens it to this hoof. */
export function ringTin(s: FuryState, e: Enemy) {
  const until = s.pony.scuffedUntil?.[e.side];
  if (until === undefined) return;
  // The clang can expose a second body while the answering hoof is still locked.
  for (const other of s.enemies) {
    if (
      other !== e &&
      other.side === e.side &&
      !bystander(other) &&
      reachesDuringLock(other, s.pony.locks[e.side])
    )
      easeContact(s, other);
  }
  if (braceHits(s, e) === 3) {
    e.dent = true;
    giveGround(s, e);
    return;
  }
  openTin(s, e, until);
}

function openTin(s: FuryState, e: Enemy, until: number) {
  const late =
    s.stop >= 48 && e.kind !== 'bomber' && !e.parade && e.rung === undefined;
  e.rung = until;
  if (!e.dent) return giveGround(s, e);
  const reply = s.stop < 48 ? 22 : s.stop < 72 ? 19 : 17;
  if (late && coveredApproach(s, e, reply)) return;
  catchBrim(e, s.time, reply, contestedReturn(s, e));
  if (late) e.brimUntil = s.time + BRIM_FOLLOW;
}

function giveGround(s: FuryState, e: Enemy) {
  if (e.path.type === 'lob' || e.path.type === 'lunge' || s.checkpoint.tries)
    return easeContact(s, e);
  // The first helmets build resistance over four stops. When healing ends,
  // overtime starts with a full shove and the faster ranks build it back.
  const early = !overtime(s.route, s.stop);
  if (!early && s.stop <= 42) return easeContact(s, e);
  const start = early ? 200 : 600;
  const mass = e.size + (e.riders ?? 0) * 0.05 + (e.hp - 1) * 0.25;
  const push = Math.max(0, Math.min(1, (e.v * mass - start) / (1.5 * start)));
  const rise = early ? (s.stop - TIN_GUARD_FROM + 4) / 7 : (s.stop - 42) / 24;
  const weight = Math.min(rise, 1);
  // Even the heaviest stack leaves 25 ticks including ordinary buffering.
  const limit =
    s.time + (1 - weight) * KICK_LOCK + weight * (0.05 - 0.11 * push);
  if (e.at < limit) knockBack(e, s.time, limit);
}

// Keep landed shots flat. Rewinding the arc would fake a second hop.
function easeContact(s: FuryState, e: Enemy) {
  const limit = e.path.type === 'lob' ? s.time : s.pony.locks[e.side];
  if (e.at < limit) knockBack(e, s.time, limit);
}

/** A body can steal the very last playable tick of a charge or a shot. */
export function checkRush(s: FuryState, side: Side) {
  for (const e of s.enemies) {
    if (e.side !== side) continue;
    if (e.path.type === 'lunge' || e.path.type === 'lob') easeContact(s, e);
  }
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
    return arcReached(e.path, at, 0.9);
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
