/**
 * The pony's live pose as a Procedural layer, laid over whatever its
 * tracks sampled: the idle shuffle of legs, tail and head, a kick that
 * throws the back legs out and tips the body, the flinch after a hit, the
 * rampage swagger, and the head the moment calls for. It reproduces
 * PonyView (games/fury/src/view/pony-view.ts) without its beat squash:
 * nothing here follows the beat, so the pony never resizes in time to it.
 */

import { dmath } from '../../../../packages/core/src/index';
import {
  attachmentAt,
  type BoneChannel,
  channelAt,
  type Pose,
  type Procedural,
  type Rig,
  slotAt,
} from '../../../../packages/rig/src/index';
import type { Grade, Side } from '../sim/types/types';
import type { PonyFace } from './pony';

/** Seconds a kick pose takes to settle back to standing. */
const KICK_TIME = 0.3;
/** Seconds a kick holds its full pose before settling. */
const KICK_HOLD = 0.07;
/** Seconds the pony reels after a hit. */
export const PONY_FLINCH_TIME = 0.45;
/** Seconds the pony wails after a whiff. */
const WAIL_TIME = 0.5;
/** How much bigger the full rampage swagger makes the pony. */
const SWAGGER_GROWTH = 0.2;
/** The legs in the order the shuffle staggers them, back legs first. */
const LEGS = ['backLeg1', 'backLeg2', 'frontLeg1', 'frontLeg2'] as const;

/** The last kick as the sim records it: when it landed (s), its grade and its height (px). */
export interface PonyKick {
  readonly at: number;
  readonly grade: Grade | 'whiff';
  readonly y: number;
}

/** What the pose reads from the sim and the level at one moment. */
export interface PonyPoseInput {
  /** Level time, s: the tick's time plus aheadS. */
  readonly time: number;
  /** The last kick, or null before any. */
  readonly kick: PonyKick | null;
  /** How far the near heel is tucked under the belly while a kick waits. */
  readonly gather?: number;
  /** When the last hit landed, s, or null before any. */
  readonly hitAt: number | null;
  /** Which side the blow came from. */
  readonly hitSide?: Side;
  /** True while a rampage lasts: the shades go on. */
  readonly rampage: boolean;
  /** 0..1: how far the pony has grown into its rampage swagger. */
  readonly swagger: number;
  /** True while the level calls for sunglasses whatever the pony does. */
  readonly cool: boolean;
  /** True on the last heart: the pony looks the worse for wear. */
  readonly lastHeart: boolean;
}

/** Where the layer writes, resolved once for its rig: Pose.local channels and the head's slot and attachments. */
interface PonyTargets {
  readonly tip: number;
  readonly shiftX: number;
  readonly lift: number;
  readonly widen: number;
  readonly heighten: number;
  readonly tailTurn: number;
  /** Rotation and stretch of each leg, in LEGS order. */
  readonly legTurns: readonly number[];
  readonly legStretches: readonly number[];
  readonly headDrop: number;
  readonly headTurn: number;
  readonly headSlot: number;
  readonly offended: number;
  readonly singed: number;
  readonly spiral: number;
  readonly shades: number;
  readonly wail: number;
  readonly grin: number;
  readonly spring: number;
}

function targetsOf(r: Rig): PonyTargets {
  const body = (channel: BoneChannel) => channelAt(r, 'body', channel);
  const face = (name: PonyFace) => attachmentAt(r, `face:${name}`);
  return {
    tip: body('rotate'),
    shiftX: body('x'),
    lift: body('y'),
    widen: body('scaleX'),
    heighten: body('scaleY'),
    tailTurn: channelAt(r, 'tail', 'rotate'),
    legTurns: LEGS.map((leg) => channelAt(r, leg, 'rotate')),
    legStretches: LEGS.map((leg) => channelAt(r, leg, 'scaleX')),
    headDrop: channelAt(r, 'head', 'y'),
    headTurn: channelAt(r, 'head', 'rotate'),
    headSlot: slotAt(r, 'head'),
    offended: attachmentAt(r, 'offended-head'),
    singed: face('singed'),
    spiral: face('spiral'),
    shades: face('shades'),
    wail: face('wail'),
    grin: face('grin'),
    spring: face('spring'),
  };
}

/** Seconds since `at`, or -1 when it has not happened. */
function since(time: number, at: number | null): number {
  return at === null ? -1 : time - at;
}

/** Strength of the last kick's pose: 1 at impact, easing to 0 over KICK_TIME. */
function kickPower(input: PonyPoseInput): number {
  const t = since(input.time, input.kick?.at ?? null);
  if (t < 0 || t > KICK_TIME) return 0;
  if (t < KICK_HOLD) return 1;
  const k = 1 - (t - KICK_HOLD) / (KICK_TIME - KICK_HOLD);
  return k * k * k;
}

/** 1 the moment a hit lands, falling to 0 over PONY_FLINCH_TIME. */
function flinch(input: PonyPoseInput): number {
  const t = since(input.time, input.hitAt);
  return t < 0 || t >= PONY_FLINCH_TIME ? 0 : 1 - t / PONY_FLINCH_TIME;
}

/** Adds `by` to channel `at` of a pose's local channels. */
function plus(local: Float64Array, at: number, by: number) {
  local[at] = (local[at] ?? 0) + by;
}

/** Multiplies channel `at` of a pose's local channels by `by`. */
function times(local: Float64Array, at: number, by: number) {
  local[at] = (local[at] ?? 1) * by;
}

/** The kick tips the body and lifts it, a flinch reels it back, the swagger grows it from the hooves up. */
function poseBody(
  p: Pose,
  at: PonyTargets,
  kick: number,
  high: number,
  input: PonyPoseInput,
) {
  const big = 1 + input.swagger * SWAGGER_GROWTH;
  const recoil = (input.hitSide ?? 1) * 0.3 * flinch(input);
  plus(p.local, at.tip, kick * (0.5 + high * 0.35) - recoil);
  plus(p.local, at.shiftX, -kick * 14);
  times(p.local, at.lift, big);
  plus(p.local, at.lift, -kick * 16 * big);
  times(p.local, at.widen, big);
  times(p.local, at.heighten, big);
}

/** A leg's idle shuffle at `time`, each leg out of step with the next. */
function shuffle(time: number, leg: number): number {
  return dmath.sin(time * 5 + leg * 1.7) * 0.04;
}

/** A back leg kicked out by `lag` of a kick's full reach and stretched with it, on top of its shuffle. */
function kickLeg(
  p: Pose,
  at: PonyTargets,
  leg: number,
  lag: number,
  reach: number,
  time: number,
) {
  plus(p.local, at.legTurns[leg] ?? -1, lag * reach + shuffle(time, leg));
  times(p.local, at.legStretches[leg] ?? -1, 1 + lag * 0.28);
}

/**
 * The legs shuffle; a kick throws the back pair out, the near one a
 * moment late, and braces the front pair.
 */
function poseLegs(
  p: Pose,
  at: PonyTargets,
  kick: number,
  high: number,
  time: number,
) {
  const reach = 1.5 - high * 0.45;
  kickLeg(p, at, 0, kick, reach, time);
  kickLeg(p, at, 1, Math.max(0, kick - 0.08), reach, time);
  plus(p.local, at.legTurns[2] ?? -1, shuffle(time, 2) - kick * 0.55);
  plus(p.local, at.legTurns[3] ?? -1, shuffle(time, 3) - kick * 0.55);
}

/** The burnt mug gives way to crossed eyes as the pony comes round. */
function dazed(at: PonyTargets, input: PonyPoseInput) {
  const hit = flinch(input);
  if (hit <= 0) return -1;
  return hit < 0.45 ? at.spiral : at.singed;
}

/**
 * The head the moment calls for, in PonyView's order: singed while
 * reeling, shades in a rampage, a wail after a whiff, shades when the
 * level is cool, a grin for a perfect kick, the battered face on the last
 * heart, offended for any other kick; -1 leaves what the tracks show.
 */
function headFor(at: PonyTargets, kick: number, input: PonyPoseInput): number {
  const grade = input.kick?.grade;
  const whiffed =
    grade === 'whiff' && since(input.time, input.kick?.at ?? null) < WAIL_TIME;
  const hurt = dazed(at, input);
  if (hurt >= 0) return hurt;
  if (input.rampage) return at.shades;
  if (whiffed) return at.wail;
  if (input.cool) return at.shades;
  if (kick > 0 && grade === 'perfect') return at.grin;
  if (input.lastHeart) return at.spring;
  return kick > 0 ? at.offended : -1;
}

/** The head bobs, ducks into a kick and turns, the hats on it. */
function poseHead(
  p: Pose,
  at: PonyTargets,
  kick: number,
  input: PonyPoseInput,
) {
  plus(p.local, at.headDrop, -kick * 4);
  plus(p.local, at.headTurn, -kick * 0.25 + dmath.sin(input.time * 2.1) * 0.03);
  const head = headFor(at, kick, input);
  if (head >= 0) p.attachment[at.headSlot] = head;
}

/** Wind up over planted forefeet, leaving the other hind leg free to connect. */
function windUp(p: Pose, at: PonyTargets, amount: number) {
  plus(p.local, at.legTurns[1] ?? -1, -0.94 * amount);
  plus(p.local, at.tip, 0.12 * amount);
  plus(p.local, at.tailTurn, -0.41 * amount);
  plus(p.local, at.headTurn, 0.16 * amount);
  plus(p.local, at.shiftX, 5 * amount);
}

/**
 * The pony's live pose as a Procedural layer for rig `r` (PONY), its
 * indexes resolved here once; run it after sample or setupPose and before
 * solveWorld. Throws a RangeError for any other rig.
 */
export function ponyPoseLayer(r: Rig): Procedural<PonyPoseInput> {
  const at = targetsOf(r);
  return (rig, p, input) => {
    if (rig !== r)
      throw new RangeError(
        `ponyPoseLayer was built for rig '${r.id}', not '${rig.id}': build one per rig.`,
      );
    const kick = kickPower(input);
    const high = Math.min(1, (input.kick?.y ?? 0) / 160);
    poseBody(p, at, kick, high, input);
    plus(p.local, at.tailTurn, dmath.sin(input.time * 3.1) * 0.18 - kick * 0.9);
    poseLegs(p, at, kick, high, input.time);
    poseHead(p, at, kick, input);
    if (input.gather) windUp(p, at, input.gather);
  };
}
