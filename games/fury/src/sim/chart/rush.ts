import { bystander, rampage } from '../combat/slay';
import { GUARD_TICKS, specialEndTick } from '../combat/special';
import { KICK_LOCK, LESSON_STOPS, STEP } from '../tuning';
import type { FuryEvent, FuryState, Note } from '../types/types';
import { entryTime } from './compose';

const BEAT = 4;
const BAR = 4 * BEAT;
const LANE_GAP = 0.25;
const PRIZE_GAP = 0.6;
const ENTRY_GAP = 0.075;

// The last hit can be a drive through the back row, after the kick itself.
function cleanFinish(s: FuryState) {
  const { lastKick, scuffedUntil } = s.pony;
  return (
    lastKick.grade === 'perfect' &&
    s.time - lastKick.at <= s.grid.beat &&
    s.tally.combo >= 3 &&
    !rampage(s) &&
    s.time >= (scuffedUntil?.[-1] ?? 0) &&
    s.time >= (scuffedUntil?.[1] ?? 0)
  );
}

function personal(ev: Extract<FuryEvent, { type: 'kill' }>) {
  return (
    !bystander(ev) &&
    (ev.cause === 'kick' || ev.cause === 'drive' || ev.cause === 'return')
  );
}

// Only revisit a gap when a contact removes a constraint or someone enters.
// A paid command can close gaps through the next bar, one beat at a time.
function allowance(s: FuryState, from: number) {
  let changed = false;
  let clean = false;
  for (let i = from; i < s.events.length; i++) {
    const ev = s.events[i];
    if (ev?.type === 'footwork') return BAR;
    changed ||= ev?.type === 'spawn' || ev?.type === 'kill';
    clean ||= ev?.type === 'kill' && personal(ev);
  }
  if (!changed) return 0;
  const saved = s.rushQuarters ?? 0;
  return clean && cleanFinish(s) ? Math.min(BAR, saved + BEAT) : saved;
}

// A new entrant can start walking under cover. Its contact must leave a
// reaction after the last pose and guard, or the end of post-hit mercy.
function warning(s: FuryState) {
  const { special, guard, backing } = s.meter;
  let end = special
    ? specialEndTick(special) + GUARD_TICKS
    : (guard?.untilTick ?? 0);
  if (backing)
    for (const move of backing)
      end = Math.max(end, specialEndTick(move) + GUARD_TICKS);
  const covered = Math.max(s.pony.invuln, end * STEP);
  return Math.max(s.time + 0.9, covered + 0.28);
}

// Keep piggy's first two returns and both authored walk-ons together.
// A tandem's second performer always follows within the first beat.
function clearAfter(n: Note, beat: number) {
  if (n.kind === 'pinata') return n.actor === 'piggy' ? 5 * beat : PRIZE_GAP;
  if (n.link !== undefined || n.kind === 'thrower' || n.kind === 'bellows')
    return beat;
  return KICK_LOCK;
}

function liveRoom(s: FuryState, n: Note, room: number) {
  for (const e of s.enemies) {
    // A fast runner already passing a slower walker cannot catch it from behind.
    if (e.crossed || e.hp <= 0 || e.at - n.at > 1e-8) continue;
    const gap = e.side === n.side ? LANE_GAP : KICK_LOCK;
    const after = Math.max(gap, clearAfter(e, s.grid.beat));
    room = Math.min(room, n.at - e.at - after);
  }
  return room;
}

function laneAfter(n: Note, left: number, right: number) {
  if (n.kind === 'pinata') return Math.max(left, right) + PRIZE_GAP;
  return (n.side === -1 ? left : right) + LANE_GAP;
}

// Entry order and arrival order can differ. A cut must fit every later
// arrival on both legs and keep the approaching group in its original order.
function roomAfter(
  s: FuryState,
  index: number,
  room: number,
  floor: number,
  left: number,
  right: number,
) {
  const minimum = s.grid.beat / BEAT - 1e-8;
  if (room < minimum) return 0;
  for (let i = index; i < s.chart.length; i++) {
    const n = s.chart[i];
    if (!n) continue;
    const after = laneAfter(n, left, right);
    room = liveRoom(s, n, Math.min(room, n.at - Math.max(floor, after)));
    if (room < minimum) return 0;
  }
  return room;
}

function pull(s: FuryState, start: number, earlier: number) {
  for (let i = start; i < s.chart.length; i++) {
    const n = s.chart[i];
    if (n) n.at -= earlier;
  }
}

function closeGap(s: FuryState, quarters: number) {
  const unit = s.grid.beat / BEAT;
  const limit = Math.min(BEAT, quarters) * unit;
  let entry = s.time + ENTRY_GAP;
  let left = s.time;
  let right = s.time;
  let floor = warning(s);
  for (let i = 0; i < s.chart.length; i++) {
    const n = s.chart[i];
    if (!n) continue;
    const next = entryTime(n);
    const room = Math.min(limit, next - entry);
    const gap = roomAfter(s, i, room, floor, left, right);
    const spent = Math.floor((gap + 1e-8) / unit);
    if (spent > 0) {
      pull(s, i, spent * unit);
      return spent;
    }
    entry = Math.max(entry, next);
    if (n.side === -1) left = Math.max(left, n.at);
    else right = Math.max(right, n.at);
    floor = Math.max(floor, n.at + clearAfter(n, s.grid.beat));
  }
  return 0;
}

/** Advance only offstage groups on the beat grid. Unused time expires with this wave. */
export function rushWave(s: FuryState, from: number) {
  if (s.phase !== 'wave' || !s.chart.length || s.stop < LESSON_STOPS) {
    delete s.rushQuarters;
    return;
  }
  const quarters = allowance(s, from);
  if (!quarters) return;
  const held = s.wind || s.meter.detonationTick !== undefined;
  const spent = held ? 0 : closeGap(s, quarters);
  if (spent < quarters) s.rushQuarters = quarters - spent;
  else delete s.rushQuarters;
}
