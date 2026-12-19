import { dmath } from '../../../../../packages/core/src/index';
import {
  channelAt,
  type Pose,
  type Rig,
} from '../../../../../packages/rig/src/index';
import type { PonyKick } from '../../rigs/pony-layer';

/** Seconds between the kicks of the dance flourish's jig. */
const JIG = Math.PI / 19;

/** The latest tap of the jig drives both the dance and the gear riding the feet. */
export function jigKick(time: number): PonyKick {
  return { at: time - (time % JIG), grade: 'good', y: 0 };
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
}

/** The pony rig's body channels the extras write. */
export function extraTargets(r: Rig): ExtraTargets {
  return {
    tip: channelAt(r, 'body', 'rotate'),
    rise: channelAt(r, 'body', 'y'),
    tailX: channelAt(r, 'tail', 'x'),
    tailY: channelAt(r, 'tail', 'y'),
    tailTurn: channelAt(r, 'tail', 'rotate'),
  };
}

/** The tail is painted about its centre, with the root 16 px to the right and 16 up. */
function tetherTail(at: ExtraTargets, p: Pose) {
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
