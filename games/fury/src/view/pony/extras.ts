import {
  type CapsPort,
  dmath,
  ease,
} from '../../../../../packages/core/src/index';
import {
  attachmentAt,
  channelAt,
  slotAt,
  type Pose,
  type Rig,
} from '../../../../../packages/rig/src/index';
import type { PonyKick } from '../../rigs/pony-layer';
import { GUARD_TICKS } from '../../sim/combat/special';
import { STEP } from '../../sim/tuning';
import type { FuryState, Side } from '../../sim/types/types';

/** Six stamps a second, two per turn. */
const STAMP_TICKS = Math.round(1 / (6 * STEP));

/** Turn on pairs of steps from the earning kick. A new tap owns its whole recovery. */
export function jigKick(
  s: FuryState,
  startTick: number,
  press: Side | null,
): (PonyKick & { facing: Side }) | null {
  const { aim, queued, aimedAt, lastKick } = s.pony;
  const { special, guard } = s.meter;
  if (press !== null || special || queued[aim]) return null;
  // A paid move can let go just before the next stamp. Never join a turn halfway through.
  const ready = Math.max(
    Math.round((Math.max(aimedAt, lastKick.at) + KICK_TIME) / STEP),
    guard ? guard.untilTick - GUARD_TICKS : 0,
  );
  const stamp = Math.floor((s.step - startTick) / STAMP_TICKS);
  const at = startTick + stamp * STAMP_TICKS;
  if (at < ready) return null;
  const pair = Math.floor(stamp / 2);
  const turn = pair % 2 === 1 && startTick + pair * 2 * STAMP_TICKS >= ready;
  const facing = turn ? aim : aim === 1 ? -1 : 1;
  return { at: at * STEP, grade: 'good', y: 0, facing };
}

/** How far up the jetpack carries the pony at full lift, px, and how far it tips it nose up, rad. */
const LIFT_HEIGHT = 46;
const LIFT_TIP = 0.14;
/**
 * Seconds a kick pose takes to settle, and holds before it does, as the
 * rig's live layer poses it (games/fury/src/rigs/pony-layer.ts#ponyPoseLayer);
 * games/fury/tests/browser/pony-triggers.spec.ts holds kickStrength to it.
 */
const KICK_TIME = 0.3;
const KICK_HOLD = 0.07;

/** What the view lays over the rig's live layer for tricks and travel. */
export interface PonyExtras {
  /** Radians of a whirl in progress. */
  readonly spin: number;
  /** 0..1: how far off the ground the jetpack has the pony. */
  readonly lift: number;
}

/** Where the extras write, resolved once for the pony rig. */
export interface ExtraTargets {
  readonly tip: number;
  readonly rise: number;
  readonly tailX: number;
  readonly tailY: number;
  readonly tailTurn: number;
  /** Paw on the retry's three stamps, measured back from GO. */
  readonly countIn: ReturnType<typeof retryStamps>;
}

/** The pony rig's body channels the extras write. */
export function extraTargets(r: Rig): ExtraTargets {
  return {
    tip: channelAt(r, 'body', 'rotate'),
    rise: channelAt(r, 'body', 'y'),
    tailX: channelAt(r, 'tail', 'x'),
    tailY: channelAt(r, 'tail', 'y'),
    tailTurn: channelAt(r, 'tail', 'rotate'),
    countIn: retryStamps(r),
  };
}

function foreleg(r: Rig, p: Pose, leg: number, lift: number, weight: number) {
  const from = p.local[leg] ?? 0;
  const to = (r.setup[leg] ?? 0) - lift;
  p.local[leg] = from + weight * (to - from);
}

// The three gumboot cues already sound on the numbers. Borrow the front
// legs from the idle scrape and let the bridle settle after each stamp.
function retryStamps(r: Rig) {
  const near = channelAt(r, 'frontLeg2', 'rotate');
  const far = channelAt(r, 'frontLeg1', 'rotate');
  const chin = channelAt(r, 'head', 'y');
  const knee = slotAt(r, 'frontLeg2');
  const straight = attachmentAt(r, 'straightLeg');
  return (p: Pose, s: FuryState, motion: CapsPort['motion']) => {
    if (s.goTick === undefined || motion === 'reduced') return;
    const left = (s.goTick - s.step) * STEP;
    // Hand back the ordinary knee a full kick before GO.
    const weight =
      ease.smoothstep((3.5 - left) / 0.14) *
      ease.smoothstep((left - KICK_TIME) / 0.17);
    if (weight <= 0) return;
    const count = Math.max(1, Math.min(3, Math.round(left)));
    const lead = left - count;
    const lift =
      ease.smoothstep((0.44 - lead) / 0.24) * ease.outQuad(lead / 0.18);
    const turn = (0.82 + 0.045 * (3 - count)) * lift;
    const drop =
      ease.smoothstep(-lead / 0.065) * ease.smoothstep((lead + 0.25) / 0.185);
    foreleg(r, p, near, count === 2 ? 0 : turn, weight);
    foreleg(r, p, far, count === 2 ? turn : 0, weight);
    p.attachment[knee] = straight;
    p.local[chin] = (p.local[chin] ?? 0) + 4 * drop - 3 * lift;
  };
}

/** The tail is painted about its centre, with the root 16 px to the right and 16 up. */
export function tetherTail(
  at: Pick<ExtraTargets, 'tailX' | 'tailY' | 'tailTurn'>,
  p: Pose,
) {
  const turn = p.local[at.tailTurn] ?? 0;
  const sin = dmath.sin(turn);
  const oneMinusCos = 1 - dmath.cos(turn);
  p.local[at.tailX] = (p.local[at.tailX] ?? 0) + 16 * (oneMinusCos - sin);
  p.local[at.tailY] = (p.local[at.tailY] ?? 0) - 16 * (oneMinusCos + sin);
}

/** Whirl and lift the body after the live layer and before solveWorld. */
export function poseExtras(at: ExtraTargets, p: Pose, e: PonyExtras): void {
  p.local[at.tip] = (p.local[at.tip] ?? 0) + e.spin - e.lift * LIFT_TIP;
  p.local[at.rise] = (p.local[at.rise] ?? 0) - e.lift * LIFT_HEIGHT;
  tetherTail(at, p);
}

/** Strength of a kick at `at` (sim s) by `time`: 1 at impact, easing to 0, as the rig's live layer poses it. */
export function kickStrength(time: number, at: number): number {
  const since = time - at;
  if (since < 0 || since > KICK_TIME) return 0;
  if (since < KICK_HOLD) return 1;
  const k = 1 - (since - KICK_HOLD) / (KICK_TIME - KICK_HOLD);
  return k * k * k;
}
