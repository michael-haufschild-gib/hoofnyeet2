import { countdownDigit } from './retry';
import { pressedLeg } from './combat/buttons';
import { BUFFER, KICK_LOCK, STEP, STRIKE } from './tuning';
import type { FuryState, Side } from './types/types';
import {
  DEMOLITION_TARGETS,
  demolitionStop,
  type Demolition,
  type DemolitionTarget,
} from './types/demolition';

/** The completed level is the zero-based stop of the upcoming fight. */
export function demolitionAt(stop: number): Demolition | null {
  if (!demolitionStop(stop)) return null;
  const index = stop / 15 - 1;
  const size = DEMOLITION_TARGETS.length;
  const target = DEMOLITION_TARGETS[index % size];
  return target
    ? { target, lap: Math.floor(index / size), ticks: 0, damage: 0 }
    : null;
}

/** A crossing and its interrupted checkpoint open the same unpaid target. */
export function beginDemolition(s: FuryState) {
  if (s.checkpoint.pending !== 'demolition') return false;
  const round = demolitionAt(s.stop);
  if (!round) return false;
  s.demolition = round;
  return true;
}

// The first four stops teach one extra beat per section. Later props change the route.
const SEAM: Record<DemolitionTarget, number> = {
  trabant: 36,
  challenger: 38,
  orphanage: 40,
  box: 42,
  binder: 44,
  moon: 44,
  planet: 44,
  cabinet: 44,
};

/** Structural damage between two consecutive part failures. */
export function demolitionSeam(round: Readonly<Demolition>) {
  return round.lap > 0 ? 44 : SEAM[round.target];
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

function panel(round: Readonly<Demolition>, piece: number) {
  // First rematch mirrors the prop. Later rebuilds borrow joints from the rest of the tour.
  const start = DEMOLITION_TARGETS.indexOf(round.target);
  const shift = Math.max(0, round.lap - 1) * (piece + 1);
  const donor = DEMOLITION_TARGETS[(start + shift) % DEMOLITION_TARGETS.length];
  const route = ROUTES[donor ?? round.target];
  return route[piece] ?? route[3];
}

/** The lit pad strikes the weak point. The other pad still dents the shell. */
export function exposedSide(round: Readonly<Demolition>): Side {
  const seam = demolitionSeam(round);
  const pattern = panel(round, Math.floor(round.damage / seam));
  const joint = Math.floor((round.damage % seam) / 2);
  const slot = Math.floor((8 * joint) / seam);
  const left = pattern[slot] === 'L';
  return left !== (round.lap % 2 === 1) ? -1 : 1;
}

/** Flight time measured in playable ticks. The fastest pair needs at least 81 ticks per panel. */
export const DEMOLITION_FLIGHT = Math.round(0.45 / STEP);
const LANDING = Math.round(0.15 / STEP);

/** The side Buttercup lands on. Three panel failures change sides, the finale keeps her there. */
export function demolitionSide(round: Readonly<Demolition>): Side {
  const broken = Math.min(3, Math.floor(round.damage / demolitionSeam(round)));
  const left = panel(round, 0)[0] === 'L';
  return left !== ((round.lap + broken) % 2 === 1) ? -1 : 1;
}

/** A grounded pony returns one. The last flight can land during the result hold. */
export function demolitionFlight(
  round: Readonly<Demolition>,
  ticks = round.ticks,
) {
  if (round.jumpedAt === undefined) return 1;
  return Math.max(0, Math.min(1, (ticks - round.jumpedAt) / DEMOLITION_FLIGHT));
}

/** Both keys pay double through landing. A drawn pad predicts the next tick. */
export function demolitionDouble(
  round: Readonly<Demolition>,
  side: Side,
  atTick = round.ticks + 1,
) {
  if (
    round.jumpedAt !== undefined &&
    atTick - round.jumpedAt < DEMOLITION_FLIGHT + LANDING
  )
    return true;
  return side === exposedSide(round);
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
  const grade = demolitionDouble(round, side, round.ticks) ? 'perfect' : 'good';
  const before = round.damage;
  const damage = Math.min(
    demolitionDamage(round),
    before + (grade === 'perfect' ? 2 : 1),
  );
  round.damage = damage;
  const effect = reaction(round, before);
  if (effect === 'break') round.jumpedAt = round.ticks;
  s.pony.queued[side] = null;
  s.pony.locks[side] = s.time + KICK_LOCK;
  s.pony.lastKick = { at: s.time, side, grade, y: 0 };
  s.events.push({
    type: 'kick',
    side,
    grade,
    d: STRIKE,
    y: 0,
    demolition: { damage, reaction: effect },
  });
}

/** The next fight still starts if the player leaves the pads alone. */
export const DEMOLITION_LIMIT = Math.round(45 / STEP);

/** The first kickable tick follows the placard and three whole seconds of countdown. */
export const DEMOLITION_GO = Math.round(3.55 / STEP);

/** The trophy has its own hold. Repeated kicks cannot dismiss the result. */
export const DEMOLITION_DISPLAY = Math.round(4.5 / STEP);

/** Workshop time starts at one on GO, then keeps running past the frozen stopwatch. */
export function workshopTick(elapsed: number) {
  return Math.max(0, elapsed - DEMOLITION_GO + 1);
}

/** The cue is shared by the placard and accessible description, including the live GO. */
export function demolitionCall(
  s: Pick<FuryState, 'demolition' | 'step' | 'levelStep'>,
) {
  const round = s.demolition;
  if (!round) return null;
  const elapsed = s.step - s.levelStep;
  const digit = countdownDigit(DEMOLITION_GO - elapsed);
  if (digit !== null) return digit;
  return elapsed < DEMOLITION_GO ? 'ready' : demolitionResult(round);
}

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
  const elapsed = workshopTick(s.step - s.levelStep);
  if (elapsed === 0) {
    s.inbox.length = 0;
    return false;
  }
  if (demolitionResult(round) === 'playing') {
    round.ticks++;
    kickTarget(s, round);
    if (demolitionResult(round) !== 'playing') {
      s.pony.queued[-1] = null;
      s.pony.queued[1] = null;
    }
  }
  s.inbox.length = 0;
  if (elapsed - round.ticks < DEMOLITION_DISPLAY) return false;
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
