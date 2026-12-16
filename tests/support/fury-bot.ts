import { kickable } from '../../lib/fury/kick';
import { choosePerk, stepFury, tapFury } from '../../lib/fury/sim';
import { SWEET } from '../../lib/fury/tuning';
import type { Enemy, FuryEvent, FuryState, Side } from '../../lib/fury/types';

const SIDES = [-1, 1] as const;

function ripe(s: FuryState, e: Enemy, side: Side) {
  if (e.kind === 'vip' || !kickable(s, e, side)) return false;
  if (e.path.type === 'arc') return (s.time - e.path.at) / e.path.span >= 0.92;
  return e.d <= SWEET - 6;
}

/** One sim step, returning the events it raised. */
export function stepOnce(s: FuryState) {
  stepFury(s);
  const events = [...s.events];
  s.events.length = 0;
  return events;
}

/**
 * Plays a run with a bot that kicks everything as it reaches the sweet zone
 * and takes the first perk offered. Stops when `done` says so, on death, or
 * after `limit` seconds of one level.
 */
export function playFury(
  s: FuryState,
  done: (s: FuryState) => boolean,
  limit = 400,
) {
  const events: FuryEvent[] = [];
  while (!done(s) && s.phase !== 'dead' && s.time < limit) {
    events.push(...stepOnce(s));
    if (s.phase === 'pick') choosePerk(s, 0);
    for (const side of SIDES)
      if (s.enemies.some((e) => ripe(s, e, side))) tapFury(s, side);
  }
  return events;
}

/** Stands there and takes it until the pony is dead. */
export function standStill(s: FuryState, limit = 120) {
  const events: FuryEvent[] = [];
  while (s.phase !== 'dead' && s.time < limit) events.push(...stepOnce(s));
  return events;
}
