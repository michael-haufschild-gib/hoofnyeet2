/**
 * The pony as a rig: Fury's double-barrelled pony (PonyView in
 * games/fury/src/view/pony-view.ts) as bones, slots and a default skin, with
 * the leg hips PonyView had before it became this rig, LEG_SIZE
 * (games/fury/src/view/pony/pivots.ts) and
 * the hoof sole of quarry:lib/game/renderer/pony-rig.ts. ponyLayer builds
 * PonyView's procedural pose as a Procedural layer, for a fresh pony at full
 * health (no flinch, rampage, flourish or flight), which is what
 * pony-pose-trace.json records. PonyView stands the hat tower 6 px left of
 * and 30 px above the head in body axes, turned with the head but not
 * swung round it, so the hats socket hangs from a 'hats' bone that the
 * layer moves with the head.
 */

import { dmath } from '@kiln/core';
import {
  attachmentAt,
  type BoneDef,
  channelAt,
  type Pose,
  type Procedural,
  type RegionAttachment,
  type Rig,
  type RigDef,
  slotAt,
} from '../../src/index.ts';

/** The leg image's height, px; it is 23 px wide. */
const LEG_HEIGHT = 58;
/** The fraction down the leg image that pivots at the hip. */
const HIP_PIVOT = 0.1;
/** The legs in the order the pose drives them, back legs first. */
const LEGS = ['backLeg1', 'backLeg2', 'frontLeg1', 'frontLeg2'] as const;

/** Height of the body's centre above the hooves when standing, px. */
const BODY_Y = -57;
/** Seconds a kick pose takes to settle back to standing. */
const KICK_TIME = 0.3;
/** The hoof's sole, as a fraction down the leg image. */
export const SOLE = 0.985;
/** Hip to sole, px: the leg bones' length. */
export const LEG_LENGTH = LEG_HEIGHT * (SOLE - HIP_PIVOT);
/** The far legs are drawn darker, behind the torso. */
const FAR_LEG_TINT = 0xc6bca5ff;
/** The alternative heads on Fury's faces sheet. */
const FACES = ['wail', 'grin', 'shades', 'skull', 'spring', 'singed'] as const;

/**
 * A leg bone hanging from its hip at (x, y) in body space. Its x axis
 * points down the leg (rotation π/2 in y-down axes), so its length reaches
 * the sole and a stretch is its scaleX.
 */
function leg(name: (typeof LEGS)[number], x: number, y: number): BoneDef {
  return {
    name,
    parent: 'body',
    x,
    y,
    rotation: Math.PI / 2,
    length: LEG_LENGTH,
  };
}

function region(frame: string, w: number, h: number): RegionAttachment {
  return {
    type: 'region',
    frame,
    x: 0,
    y: 0,
    rotation: 0,
    w,
    h,
    pivot: [0.5, 0.5],
  };
}

/** The leg image, turned back upright against its bone's downward axis. */
export const LEG_IMAGE: RegionAttachment = {
  type: 'region',
  frame: 'sprites/straightLeg',
  x: 0,
  y: 0,
  rotation: -Math.PI / 2,
  w: 23,
  h: LEG_HEIGHT,
  pivot: [0.5, HIP_PIVOT],
};

/** Heads by attachment name: the plain head, the offended one and each face. */
const HEADS: Record<string, RegionAttachment> = {
  head: region('sprites/head', 71, 87),
  'offended-head': region('sprites/offended-head', 71, 66),
  ...Object.fromEntries(
    FACES.map((face) => [`face:${face}`, region(`faces/${face}`, 86, 87)]),
  ),
};

/**
 * The pony. 'root' stands where the hooves touch the ground and 'body' is
 * PonyView's rig container; the slots follow its draw order.
 */
export const PONY: RigDef = {
  id: 'pony',
  bones: [
    { name: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 0 },
    { name: 'body', parent: 'root', x: 0, y: BODY_Y, rotation: 0, length: 0 },
    { name: 'tail', parent: 'body', x: -63, y: -1, rotation: 0, length: 0 },
    { name: 'torso', parent: 'body', x: 0, y: 0, rotation: 0, length: 0 },
    { name: 'head', parent: 'body', x: 47, y: -27, rotation: 0, length: 0 },
    { name: 'hats', parent: 'body', x: 41, y: -57, rotation: 0, length: 0 },
    leg('backLeg1', -31, 5),
    leg('backLeg2', -40, 5),
    leg('frontLeg1', 27, 5),
    leg('frontLeg2', 36, 5),
  ],
  slots: [
    { name: 'tail', bone: 'tail', attachment: 'tail' },
    {
      name: 'backLeg1',
      bone: 'backLeg1',
      attachment: 'straightLeg',
      rgba: FAR_LEG_TINT,
    },
    {
      name: 'frontLeg1',
      bone: 'frontLeg1',
      attachment: 'straightLeg',
      rgba: FAR_LEG_TINT,
    },
    { name: 'torso', bone: 'torso', attachment: 'torso' },
    { name: 'backLeg2', bone: 'backLeg2', attachment: 'straightLeg' },
    { name: 'frontLeg2', bone: 'frontLeg2', attachment: 'straightLeg' },
    { name: 'head', bone: 'head', attachment: 'head' },
  ],
  skins: {
    default: {
      tail: { tail: region('sprites/tail', 43, 65) },
      backLeg1: { straightLeg: LEG_IMAGE },
      frontLeg1: { straightLeg: LEG_IMAGE },
      torso: { torso: region('sprites/torso', 108, 75) },
      backLeg2: { straightLeg: LEG_IMAGE },
      frontLeg2: { straightLeg: LEG_IMAGE },
      head: HEADS,
    },
  },
  clips: {},
  sockets: {
    hats: { bone: 'hats', x: 0, y: 0, rotation: 0 },
    hoof: { bone: 'frontLeg2', x: LEG_LENGTH, y: 0, rotation: -Math.PI / 2 },
  },
};

/** Every frame the pony's skin draws. */
export const PONY_FRAMES: ReadonlySet<string> = new Set([
  'sprites/tail',
  'sprites/straightLeg',
  'sprites/torso',
  'sprites/head',
  'sprites/offended-head',
  ...FACES.map((face) => `faces/${face}`),
]);

/** A kick's grade, as Fury's sim records it. */
export type KickGrade = 'whiff' | 'good' | 'perfect';

/** What the pose reads from the sim at one moment. */
export interface PonyInput {
  /** Level time, seconds. */
  readonly time: number;
  /** The last kick: when it landed (s), its grade and its height (px), or null before any. */
  readonly kick: {
    readonly at: number;
    readonly grade: KickGrade;
    readonly y: number;
  } | null;
  /** The beat grid: seconds per beat and the time of beat zero. */
  readonly beat: number;
  readonly zero: number;
}

function easeOut(k: number): number {
  return 1 - (1 - k) * (1 - k) * (1 - k);
}

/** Strength of the last kick's pose: 1 at impact, easing to 0 over KICK_TIME. */
function kickPower(input: PonyInput): number {
  if (input.kick === null) return 0;
  const since = input.time - input.kick.at;
  if (since < 0 || since > KICK_TIME) return 0;
  if (since < 0.07) return 1;
  return 1 - easeOut((since - 0.07) / (KICK_TIME - 0.07));
}

/** How far through the current beat `time` is, 0 to 1. */
function beatPhase(input: PonyInput): number {
  const beats = (input.time - input.zero) / input.beat;
  return beats - Math.floor(beats);
}

/** The pose indexes the pony's layer writes, resolved once for its rig. */
interface PonyIndexes {
  readonly body: {
    readonly rotate: number;
    readonly x: number;
    readonly y: number;
    readonly scaleX: number;
    readonly scaleY: number;
  };
  readonly tailRotate: number;
  /** Each leg's rotation and scaleX, in LEGS order. */
  readonly legRotate: readonly number[];
  readonly legScaleX: readonly number[];
  readonly headY: number;
  readonly headRotate: number;
  readonly hatsY: number;
  readonly hatsRotate: number;
  readonly headSlot: number;
  readonly heads: {
    readonly plain: number;
    readonly offended: number;
    readonly grin: number;
  };
}

function indexesOf(r: Rig): PonyIndexes {
  return {
    body: {
      rotate: channelAt(r, 'body', 'rotate'),
      x: channelAt(r, 'body', 'x'),
      y: channelAt(r, 'body', 'y'),
      scaleX: channelAt(r, 'body', 'scaleX'),
      scaleY: channelAt(r, 'body', 'scaleY'),
    },
    tailRotate: channelAt(r, 'tail', 'rotate'),
    legRotate: LEGS.map((leg) => channelAt(r, leg, 'rotate')),
    legScaleX: LEGS.map((leg) => channelAt(r, leg, 'scaleX')),
    headY: channelAt(r, 'head', 'y'),
    headRotate: channelAt(r, 'head', 'rotate'),
    hatsY: channelAt(r, 'hats', 'y'),
    hatsRotate: channelAt(r, 'hats', 'rotate'),
    headSlot: slotAt(r, 'head'),
    heads: {
      plain: attachmentAt(r, 'head'),
      offended: attachmentAt(r, 'offended-head'),
      grin: attachmentAt(r, 'face:grin'),
    },
  };
}

/** Adds `by` to local channel `at`, on top of what the pose holds. */
function add(p: Pose, at: number, by: number) {
  p.local[at] = (p.local[at] ?? 0) + by;
}

/** Multiplies local channel `at` by `by`. */
function scale(p: Pose, at: number, by: number) {
  p.local[at] = (p.local[at] ?? 1) * by;
}

function poseBody(
  p: Pose,
  at: PonyIndexes,
  kick: number,
  high: number,
  pulse: number,
) {
  add(p, at.body.rotate, kick * (0.5 + high * 0.35));
  add(p, at.body.x, -kick * 14);
  add(p, at.body.y, -kick * 16 + pulse * 3);
  scale(p, at.body.scaleX, 1 + pulse * 0.03);
  scale(p, at.body.scaleY, 1 - pulse * 0.05);
}

function poseLegs(
  p: Pose,
  at: PonyIndexes,
  kick: number,
  high: number,
  time: number,
) {
  const reach = 1.5 - high * 0.45;
  for (let index = 0; index < LEGS.length; index += 1) {
    const back = index < 2;
    const shuffle = dmath.sin(time * 5 + index * 1.7) * 0.04;
    const lag = back && index === 1 ? Math.max(0, kick - 0.08) : kick;
    add(
      p,
      at.legRotate[index] ?? -1,
      back ? lag * reach + shuffle : -kick * 0.55 + shuffle,
    );
    scale(p, at.legScaleX[index] ?? -1, back ? 1 + lag * 0.28 : 1);
  }
}

/** The head's attachment: a grin for a perfect kick, offended for any other. */
function headFor(at: PonyIndexes, kick: number, input: PonyInput): number {
  if (kick > 0 && input.kick?.grade === 'perfect') return at.heads.grin;
  return kick > 0 ? at.heads.offended : at.heads.plain;
}

/** The head bobs and turns, and the hats with it. */
function poseHead(p: Pose, at: PonyIndexes, kick: number, input: PonyInput) {
  const turn = -kick * 0.25 + dmath.sin(input.time * 2.1) * 0.03;
  add(p, at.headY, -kick * 4);
  add(p, at.headRotate, turn);
  add(p, at.hatsY, -kick * 4);
  add(p, at.hatsRotate, turn);
  p.attachment[at.headSlot] = headFor(at, kick, input);
}

/**
 * PonyView's pose as a Procedural layer for rig `r`, its indexes resolved
 * here once: on top of the setup pose, the beat pulse squashes the body,
 * the tail and legs sway, and a kick throws the back legs out, tips the
 * body and turns the head. The layer refuses any other rig with a
 * RangeError.
 */
export function ponyLayer(r: Rig): Procedural<PonyInput> {
  const at = indexesOf(r);
  return (rig, p, input) => {
    if (rig !== r)
      throw new RangeError(
        `ponyLayer was built for rig '${r.id}', not for '${rig.id}': build one per rig.`,
      );
    const kick = kickPower(input);
    const high = Math.min(1, (input.kick?.y ?? 0) / 160);
    poseBody(p, at, kick, high, dmath.exp(-beatPhase(input) * 5));
    add(p, at.tailRotate, dmath.sin(input.time * 3.1) * 0.18 - kick * 0.9);
    poseLegs(p, at, kick, high, input.time);
    poseHead(p, at, kick, input);
  };
}
