import { ease } from '../../../../../packages/core/src/index';
import { braceHits, tinGuard, type KickPreview } from '../../sim/combat/carry';
import { chargedDrive, drivePosition } from '../../sim/combat/missiles';
import { strikeBeat, weighKick } from '../../sim/combat/kick';
import { venueAt } from '../../sim/content/venues';
import type { Enemy, FuryState, Side } from '../../sim/types/types';
import { SPAWN } from '../../sim/tuning';
import { alleyDepth } from './alley';

const PAIR_BACK = 460;
const PAIR_MARGIN = 22;

/** Give the next beat the foreground until someone comes into actual kicking range. @hot */
export function leadsLane(s: FuryState, side: Side) {
  let target: Enemy | undefined;
  let approach: Enemy | undefined;
  let due = s.time + 1.3;
  for (const e of s.enemies) {
    target = weighKick(s, side, e, target);
    if (target || e.side !== side || e.crossed || e.path.type === 'arc')
      continue;
    const beat = strikeBeat(s, e) ?? due;
    if (beat < due) {
      due = beat;
      approach = e;
    }
  }
  return target ?? approach;
}

/** A catch belongs to the lane where the prize is coming down. */
export function approachesLane(e: Enemy, side: Side) {
  if (e.crossed) return false;
  if (e.path.type !== 'arc') return e.side === side;
  return (e.path.to < 0 ? -1 : 1) === side;
}

function driveAhead(s: FuryState, next: Enemy) {
  for (const m of s.missiles) {
    if (m.side !== next.side || drivePosition(m) > next.d) continue;
    if (chargedDrive(m) && m.actor !== 'gutterBall') return true;
  }
  return false;
}

function tinCount(s: FuryState, target: Enemy, press: KickPreview) {
  if (tinGuard(s, target, press) !== 'braced') return '';
  return braceHits(s, target) === 3 ? '×3' : '×2';
}

/** A kickable body wins over any forecast. Drives clear hats before those warnings could be read. */
export function tinWarning(
  s: FuryState,
  press: KickPreview,
  target?: Enemy,
  next?: Enemy,
) {
  if (s.meter.armed) return '';
  if (target) return tinCount(s, target, press);
  if (!next || !tinGuard(s, next, press)) return '';
  const sweep = s.meter.sweep;
  if (s.time < sweep.until && (!sweep.side || next.side === sweep.side))
    return '';
  return driveAhead(s, next) ? '' : 'WAIT';
}

/** The cue and the actual blow stay on the same rail, even under a full camera punch. */
export function safeToe(span: number) {
  return (span - 48) / 1.12;
}

/**
 * Narrow stages bend upstage after the sweet spot. The distance starts
 * with the same derivative as the flat lane and increases strictly to
 * the longest assisted strike. The entrance itself stays outside the frame.
 * @hot
 */
export function laneDepth(span: number, d: number, tandem = false) {
  const front = 150;
  // With the lead in reach, its mate can still be a whole beat upstage.
  const back = tandem ? PAIR_BACK : 420;
  const end = safeToe(span) - (tandem ? PAIR_MARGIN : 9);
  if (d <= front || d >= SPAWN || end >= back) return 0;
  const turn = back - Math.max(front + 20, end);
  if (d >= back) return (turn * (SPAWN - d)) / (SPAWN - back);
  const t = d - front;
  const slope = turn / ((back - front - turn) * (back - front));
  return t - t / (1 + slope * t);
}

/** The far end runs up the bank so the approaching crowd can see over the front row. @hot */
export function laneRise(depth: number) {
  return depth * 0.29;
}

/** The nearer actor must stay in front even after its mate goes flying. */
export function approachLane(s: FuryState, e: Enemy) {
  if (e.kind === 'shot' || e.kind === 'boss') return 0;
  if (e.kind !== 'tandem') return ((e.uid * 7) % 5) * 3;
  return venueAt(s.route, s.stop).resident?.partner === e.actor ? 0 : 12;
}

/** Separate faces around the bend, then put both feet back on the flat for contact. @hot */
export function approachFloor(
  e: Pick<Enemy, 'kind'>,
  lane: number,
  depth: number,
  d: number,
  span: number,
) {
  if (e.kind !== 'tandem') return lane - laneRise(depth);
  if (lane !== 0) return lane - depth * 0.12;
  const bank = ease.smoothstep((PAIR_BACK + PAIR_MARGIN - safeToe(span)) / 180);
  const uphill = ease.smoothstep((d - 110) / 80);
  return lane - laneRise(depth) - 46 * bank * uphill;
}

/** The bowling run and the headliner's fixed platform have their own sightlines. @hot */
export function approachDepth(
  e: Pick<Enemy, 'kind' | 'actor'>,
  span: number,
  d: number,
) {
  if (e.kind === 'boss' || e.kind === 'shot') return 0;
  if (e.actor === 'gutterBall' || e.actor === 'pulletPin')
    return alleyDepth(span, d);
  return laneDepth(span, d, e.kind === 'tandem');
}
