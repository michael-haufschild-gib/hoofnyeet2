import { pressedLeg } from './combat/buttons';
import { BUFFER, KICK_LOCK, STEP, STRIKE } from './tuning';
import type { FuryState, Side } from './types/types';
import {
  DEMOLITION_TARGETS,
  type Demolition,
  type DemolitionTarget,
} from './types/demolition';

/** The completed level is the zero-based stop of the upcoming fight. */
export function demolitionAt(stop: number): Demolition | null {
  if (stop <= 0 || stop % 15 !== 0) return null;
  const index = stop / 15 - 1;
  const size = DEMOLITION_TARGETS.length;
  const target = DEMOLITION_TARGETS[index % size];
  return target
    ? { target, lap: Math.floor(index / size), ticks: 0, damage: 0 }
    : null;
}

// The first four stops teach one extra beat per section. Later props change the route.
const SEAM: Record<DemolitionTarget, number> = {
  trabant: 8,
  challenger: 10,
  orphanage: 12,
  box: 14,
  binder: 16,
  moon: 16,
  planet: 16,
  cabinet: 16,
};

/** Structural damage between two consecutive part failures. */
export function demolitionSeam(round: Readonly<Demolition>) {
  return round.lap > 0 ? 16 : SEAM[round.target];
}

/** Each prop sheds three pieces before the final collapse. */
export function demolitionDamage(round: Readonly<Demolition>) {
  return 4 * demolitionSeam(round);
}

type Pad = 'L' | 'R';
type Seam = `${Pad}${Pad}${Pad}${Pad}`;
type Route = readonly [Seam, Seam, Seam, Seam];

// A dent is half a clean blow. Each new prop adds one turn to its quickest route.
const ROUTES: Record<DemolitionTarget, Route> = {
  trabant: ['LLLL', 'RRRR', 'LLLL', 'RRRR'],
  challenger: ['RRRL', 'LLLR', 'RLLL', 'LRRR'],
  orphanage: ['LLRR', 'RRLL', 'LRRR', 'LLRR'],
  box: ['RRRL', 'LLRL', 'LLLR', 'RRLR'],
  binder: ['LLRR', 'LLRR', 'LLRR', 'LLRR'],
  moon: ['LRRL', 'RLLR', 'RLLR', 'RRLL'],
  planet: ['RLRL', 'LLRR', 'RLRL', 'RRLL'],
  cabinet: ['LRLL', 'RRLR', 'RLRR', 'LRLL'],
};

/** The exposed end of the current joint. Both hooves can damage it. */
export function exposedSide(round: Readonly<Demolition>): Side {
  const seam = demolitionSeam(round);
  const piece = Math.floor(round.damage / seam);
  // First rematch mirrors the prop. Later rebuilds borrow joints from the rest of the tour.
  const start = DEMOLITION_TARGETS.indexOf(round.target);
  const shift = Math.max(0, round.lap - 1) * (piece + 1);
  const donor = DEMOLITION_TARGETS[(start + shift) % DEMOLITION_TARGETS.length];
  const route = ROUTES[donor ?? round.target];
  const pattern = route[piece] ?? route[3];
  const joint = Math.floor((round.damage % seam) / 2);
  const slot = Math.floor((8 * joint) / seam);
  const left = pattern[slot] === 'L';
  return left !== (round.lap % 2 === 1) ? -1 : 1;
}

function reaction(round: Demolition, before: number) {
  const { damage } = round;
  const seam = demolitionSeam(round);
  if (damage === demolitionDamage(round)) return 'finish';
  return Math.floor(damage / seam) > Math.floor(before / seam)
    ? 'break'
    : 'dent';
}

function impact(s: FuryState, round: Demolition, side: Side) {
  const grade = side === exposedSide(round) ? 'perfect' : 'good';
  const before = round.damage;
  const damage = Math.min(
    demolitionDamage(round),
    before + (grade === 'perfect' ? 2 : 1),
  );
  round.damage = damage;
  s.pony.queued[side] = null;
  s.pony.locks[side] = s.time + KICK_LOCK;
  s.pony.lastKick = { at: s.time, side, grade, y: 0 };
  s.events.push({
    type: 'kick',
    side,
    grade,
    d: STRIKE,
    y: 0,
    demolition: { damage, reaction: reaction(round, before) },
  });
}

/** The next fight still starts if the player leaves the pads alone. */
export const DEMOLITION_LIMIT = Math.round(15 / STEP);

const DISPLAY_TICKS = Math.round(1.8 / STEP);

/** Display the actual contact time even while the wreckage lands. */
export function demolitionResult(round: Readonly<Demolition>) {
  if (round.damage === demolitionDamage(round)) return 'wrecked';
  return round.ticks >= DEMOLITION_LIMIT ? 'timeout' : 'playing';
}

function release(s: FuryState, round: Demolition, side: Side) {
  const { queued, locks } = s.pony;
  const held = queued[side];
  if (!held || s.time < locks[side]) return;
  queued[side] = null;
  if (s.time <= held.until && round.damage < demolitionDamage(round))
    impact(s, round, side);
}

function kickTarget(s: FuryState, round: Demolition) {
  release(s, round, -1);
  release(s, round, 1);
  const { pony } = s;
  for (const button of s.inbox) {
    if (round.damage === demolitionDamage(round)) break;
    const side = pressedLeg(button);
    if (!side) continue;
    pony.aim = side;
    pony.aimedAt = s.time;
    if (s.time < pony.locks[side])
      pony.queued[side] = { until: s.time + BUFFER, bided: false };
    else impact(s, round, side);
  }
}

/** The target alone can take damage. A victory lap cannot charge a weapon or break a combo. */
export function stepDemolition(s: FuryState, round: Demolition) {
  if (demolitionResult(round) === 'playing') {
    round.ticks++;
    kickTarget(s, round);
    if (demolitionResult(round) !== 'playing') {
      s.pony.queued[-1] = null;
      s.pony.queued[1] = null;
    }
  }
  s.inbox.length = 0;
  if (s.step - s.levelStep - round.ticks < DISPLAY_TICKS) return false;
  // Leave the entire intermission out of the fight's active clocks.
  const held = s.time - s.since;
  // An extra rounding step in seconds can push an exact opening shot one tick late.
  const heldTicks = s.step - s.levelStep;
  for (const gadget of s.gadgets)
    gadget.next = (Math.round(gadget.next / STEP) + heldTicks) * STEP;
  if (s.crewAt !== undefined) s.crewAt += held;
  if (s.meter.until > s.since) s.meter.until += held;
  if (s.pony.beansAt > s.since) s.pony.beansAt += held;
  return true;
}
