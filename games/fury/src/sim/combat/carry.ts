import { RIDERS_FROM } from '../chart/riders';
import { STRIKE, SWEET } from '../tuning';
import type { Enemy, FuryState, Side } from '../types/types';

/** A miss costs only the extra force on this side, not the next kick, counter or PERFECT. */
export function scuff(s: FuryState, side: Side) {
  if (s.stop < RIDERS_FROM) return;
  const tired = (s.pony.scuffedUntil ??= {});
  tired[side] = s.time + 0.32;
}

/** The sweet spot still counts during a move that makes every tap PERFECT. */
export function planted(s: FuryState, e: Enemy) {
  if (s.stop < RIDERS_FROM || s.time < (s.pony.scuffedUntil?.[e.side] ?? 0))
    return false;
  if (e.kind === 'pinata' && e.path.type === 'arc')
    return s.time - e.path.at >= e.path.span * 0.9;
  return Math.abs(e.d - STRIKE) <= (SWEET - STRIKE) * s.mods.sweet;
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
