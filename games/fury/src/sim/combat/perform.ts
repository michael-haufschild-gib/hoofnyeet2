import {
  commandShow,
  type CommandHit,
  type CommandStrike,
} from '../types/command';
import type { FootMark } from '../types/footwork';
import type { SpecialAttack } from '../types/special';
import type { Enemy, FuryState } from '../types/types';
import { wound } from './blast';
import { redeemSpecial } from './charge';
import { STEP } from '../tuning';
import { kickable } from './kick';
import { bystander } from './slay';

/** Fixed combat ticks before the same command can perform again. */
export const COMMAND_REST_TICKS = Math.round(14 / STEP);

/** The shortest show is longer than its guard, so only one entry can expire per tick. */
export function restCommands(s: FuryState) {
  const list = s.meter.resting;
  if (!list || (s.phase !== 'wave' && s.phase !== 'boss')) return;
  for (const move of list) move.ticks--;
  if (list[0]?.ticks === 0) list.shift();
  if (!list.length) delete s.meter.resting;
}

/** A cooling repeat earns a switch prompt, never an ordinary attack. */
export function commandResting(s: FuryState, mark: FootMark) {
  if (!s.meter.resting) return false;
  for (const move of s.meter.resting) if (move.code === mark.code) return true;
  return false;
}

function reachable(s: FuryState, e: Enemy, blow: CommandStrike) {
  if (e.crossed || e.hp <= 0 || bystander(e) || e.d > blow.reach) return false;
  if (e.kind === 'boss') return kickable(s, e, e.side);
  return blow.count === 'all' || e.path.type !== 'arc';
}

// Work front to back. The same survivor cannot spend a second target slot.
function closest(
  s: FuryState,
  move: SpecialAttack,
  blow: CommandStrike,
  mark: FootMark,
) {
  const lane = -mark.side * blow.side;
  let first: Enemy | undefined;
  for (const e of s.enemies) {
    if (lane && e.side !== lane) continue;
    if (first && first.d <= e.d) continue;
    if (reachable(s, e, blow) && !move.caught.includes(e.uid)) first = e;
  }
  return first;
}

function contact(
  s: FuryState,
  move: SpecialAttack,
  e: Enemy,
  footwork: CommandHit,
) {
  const { uid, side, x, y, kind } = e;
  redeemSpecial(s, move.atHit);
  move.caught.push(uid);
  s.events.push({
    type: 'hit',
    source: 'special',
    footwork,
    uid,
    side,
    x,
    y,
    kind,
    grade: 'good',
  });
  const crush =
    footwork.code === 'LLRR.LLR' || commandShow(footwork.code).limit === 'all';
  const damage = kind === 'boss' ? 1 : crush ? e.hp : 2;
  // Passenger drives and secondary blasts would bypass a command's victim limit.
  wound(s, e, damage, 'special', 'good', move.caught.length);
}

// Both crowd finales have a single simultaneous strike. Iterate backwards
// because removing one victim closes the live array around its neighbours.
function finale(
  s: FuryState,
  move: SpecialAttack,
  mark: FootMark,
  blow: CommandStrike,
) {
  let order = 0;
  for (let i = s.enemies.length - 1; i >= 0; i--) {
    const e = s.enemies[i];
    if (!e || !reachable(s, e, blow)) continue;
    contact(s, move, e, { ...mark, strike: 0, order: order++ });
  }
}

function strikeAt(strikes: readonly CommandStrike[], age: number) {
  for (let i = 0; i < strikes.length; i++)
    if (strikes[i]?.tick === age) return i;
  return -1;
}

/** Apply only this command's scheduled attacks, leaving ordinary SPECIAL damage out. */
export function performCommand(
  s: FuryState,
  move: SpecialAttack,
  mark: FootMark,
) {
  const show = commandShow(mark.code);
  const strike = strikeAt(show.strikes, s.step - move.startTick);
  const blow = show.strikes[strike];
  if (!blow) return;
  if (blow.count === 'all') return finale(s, move, mark, blow);
  for (let order = 0; order < blow.count; order++) {
    if (move.caught.length === show.limit) return;
    const e = closest(s, move, blow, mark);
    if (!e) return;
    contact(s, move, e, { ...mark, strike, order });
  }
}
