import { dmath } from '../../../../../packages/core/src/index';
import {
  channelAt,
  type Pose,
  type Rig,
} from '../../../../../packages/rig/src/index';

/** What a busy level leaves a coat looking like, and the far legs, which are drawn darker. */
const GORE = 0xc0283a;
const FAR_GORE = 0x8a1422;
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

/** What the view lays over the rig's live layer: a trick's whirl, the jetpack's lift and the blood soaked up. */
export interface PonyExtras {
  /** Radians of a whirl in progress. */
  readonly spin: number;
  /** 0..1: how far off the ground the jetpack has the pony. */
  readonly lift: number;
  /** 0..1: how far each part's tint has gone to gore. */
  readonly stain: number;
}

/** Where the extras write, resolved once for the pony rig. */
export interface ExtraTargets {
  readonly tip: number;
  readonly rise: number;
  readonly tailX: number;
  readonly tailY: number;
  readonly tailTurn: number;
  /** Per slot: its setup tint's colour and alpha, and the gore it stains to. */
  readonly tints: readonly {
    readonly rgb: number;
    readonly alpha: number;
    readonly gore: number;
  }[];
}

/** The pony rig's body channels and slot tints the extras write. */
export function extraTargets(r: Rig): ExtraTargets {
  return {
    tip: channelAt(r, 'body', 'rotate'),
    rise: channelAt(r, 'body', 'y'),
    tailX: channelAt(r, 'tail', 'x'),
    tailY: channelAt(r, 'tail', 'y'),
    tailTurn: channelAt(r, 'tail', 'rotate'),
    tints: Array.from(r.setupRgba, (rgba) => {
      const rgb = rgba >>> 8;
      return {
        rgb,
        alpha: rgba & 0xff,
        gore: rgb === 0xffffff ? GORE : FAR_GORE,
      };
    }),
  };
}

/** Where the red, green and blue bytes sit in 0xRRGGBB. */
const CHANNELS = [16, 8, 0] as const;

/** Blends one 0xRRGGBB colour `k` of the way to another. */
function blend(from: number, to: number, k: number) {
  let out = 0;
  for (const shift of CHANNELS) {
    const a = (from >> shift) & 255;
    const b = (to >> shift) & 255;
    out |= Math.round(a + (b - a) * k) << shift;
  }
  return out;
}

/** The tail is painted about its centre, with the root 16 px to the right and 16 up. */
function tetherTail(at: ExtraTargets, p: Pose) {
  const turn = p.local[at.tailTurn] ?? 0;
  const sin = dmath.sin(turn);
  const oneMinusCos = 1 - dmath.cos(turn);
  p.local[at.tailX] = (p.local[at.tailX] ?? 0) + 16 * (oneMinusCos - sin);
  p.local[at.tailY] = (p.local[at.tailY] ?? 0) - 16 * (oneMinusCos + sin);
}

/**
 * Lays `e` over pose `p` after the live layer and before solveWorld: the
 * whirl and the jetpack turn and raise the body, and the stain tints every
 * part towards gore.
 */
export function poseExtras(at: ExtraTargets, p: Pose, e: PonyExtras): void {
  p.local[at.tip] = (p.local[at.tip] ?? 0) + e.spin - e.lift * LIFT_TIP;
  p.local[at.rise] = (p.local[at.rise] ?? 0) - e.lift * LIFT_HEIGHT;
  tetherTail(at, p);
  for (let slot = 0; slot < at.tints.length; slot += 1) {
    const tint = at.tints[slot];
    if (tint === undefined) continue;
    const rgb = e.stain > 0 ? blend(tint.rgb, tint.gore, e.stain) : tint.rgb;
    p.rgba[slot] = ((rgb << 8) | tint.alpha) >>> 0;
  }
}

/** Strength of a kick at `at` (sim s) by `time`: 1 at impact, easing to 0, as the rig's live layer poses it. */
export function kickStrength(time: number, at: number): number {
  const since = time - at;
  if (since < 0 || since > KICK_TIME) return 0;
  if (since < KICK_HOLD) return 1;
  const k = 1 - (since - KICK_HOLD) / (KICK_TIME - KICK_HOLD);
  return k * k * k;
}
