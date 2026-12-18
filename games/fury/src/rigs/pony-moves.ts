/**
 * The pony's keyed moves, played on tracks over its setup pose: idle
 * breathing, the gallop between levels, a stagger when hit, the rampage
 * stance, a victory rear, dizzy, exhausted and a taunt. Each anticipates,
 * follows through and settles with an overshoot, the head (and the mane
 * painted on it) and the tail lagging the body. No move keys a scale or a
 * tint, so none resizes or brightens the pony whatever speed it plays at.
 */

import type { ClipDef } from '../../../../packages/rig/src/index';
import { PONY_ACTS } from './pony-acts';
import { HEAVE, type PonyMoveKeys, ponyClip, SNAP, SWING } from './pony-keys';

/** Breathe, scrape the dirt impatiently, offer a smug side-eye, flick the tail. */
const BREATHE: PonyMoveKeys = {
  duration: 2.4,
  rotate: {
    head: [
      [0, 0, SWING],
      [0.34, -0.09, SWING],
      [0.53, 0.11, SNAP],
      [0.67, -0.16, SWING],
      [1, 0],
    ],
    tail: [
      [0, 0, SWING],
      [0.39, 0.16, SWING],
      [0.57, -0.22, SNAP],
      [0.7, 0.45, SWING],
      [0.86, -0.11, SWING],
      [1, 0],
    ],
    frontLeg2: [
      [0, 0],
      [0.33, 0, SWING],
      [0.47, -0.55, HEAVE],
      [0.55, 0.19, SWING],
      [0.68, 0],
    ],
  },
  y: {
    torso: [
      [0, 0, SWING],
      [0.4, -1.2, SWING],
      [1, 0],
    ],
    head: [
      [0, 0, SWING],
      [0.36, -2.1, SWING],
      [0.54, 3, SNAP],
      [0.67, -3, SWING],
      [1, 0],
    ],
  },
  show: {
    head: [
      [0, 'head'],
      [0.62, 'face:smirk'],
      [0.87, 'head'],
    ],
    frontLeg2: [
      [0, 'straightLeg'],
      [0.39, 'bentLeg'],
      [0.51, 'straightLeg'],
    ],
  },
};

/**
 * Travel: a rotary gallop, the far legs leading, four footfalls and a
 * gathered moment of flight; the tail streams out behind.
 */
const GALLOP: PonyMoveKeys = {
  duration: 0.48,
  rotate: {
    body: [
      [0, -0.02],
      [0.12, -0.07, SWING],
      [0.45, 0.07, SWING],
      [0.75, 0, SWING],
      [1, -0.02],
    ],
    head: [
      [0, 0.02, SWING],
      [0.2, -0.06, SWING],
      [0.55, 0.1, SWING],
      [0.85, -0.04, SWING],
      [1, 0.02],
    ],
    tail: [
      [0, 0.55, SWING],
      [0.2, 0.7, SWING],
      [0.45, 0.5, SWING],
      [0.7, 0.68, SWING],
      [1, 0.55],
    ],
    backLeg1: [
      [0, -0.45],
      [0.35, 0.55, SWING],
      [0.7, -0.2],
      [1, -0.45],
    ],
    backLeg2: [
      [0, -0.38],
      [0.08, -0.45],
      [0.43, 0.55, SWING],
      [0.78, -0.2],
      [1, -0.38],
    ],
    frontLeg1: [
      [0, -0.28],
      [0.3, -0.55],
      [0.58, 0.45, SWING],
      [0.8, -0.1],
      [1, -0.28],
    ],
    frontLeg2: [
      [0, -0.21],
      [0.38, -0.55],
      [0.66, 0.45, SWING],
      [0.88, -0.1],
      [1, -0.21],
    ],
  },
  y: {
    body: [
      [0, 2.5, SWING],
      [0.17, -1.5, SWING],
      [0.33, 2, SWING],
      [0.46, -1.5, SWING],
      [0.58, -0.5, SWING],
      [0.75, -4, SWING],
      [1, 2.5],
    ],
  },
  show: {
    backLeg1: [
      [0, 'straightLeg'],
      [0.4, 'bentLeg'],
      [0.85, 'straightLeg'],
    ],
    backLeg2: [
      [0, 'straightLeg'],
      [0.48, 'bentLeg'],
      [0.93, 'straightLeg'],
    ],
    frontLeg1: [
      [0, 'bentLeg'],
      [0.18, 'straightLeg'],
      [0.62, 'bentLeg'],
    ],
    frontLeg2: [
      [0, 'bentLeg'],
      [0.26, 'straightLeg'],
      [0.7, 'bentLeg'],
    ],
  },
  cues: [
    [0, 'footfall'],
    [0.08, 'footfall'],
    [0.3, 'footfall'],
    [0.38, 'footfall'],
  ],
};

/**
 * Rampage: low and square like a bull, glaring down the track, pawing the
 * ground with a snort while the tail lashes.
 */
const RAMPAGE: PonyMoveKeys = {
  duration: 0.9,
  rotate: {
    body: [
      [0, 0.05, SWING],
      [0.5, 0.07, SWING],
      [1, 0.05],
    ],
    head: [
      [0, 0.3, SWING],
      [0.4, 0.22, SNAP],
      [0.5, 0.4, SWING],
      [0.72, 0.27, SWING],
      [1, 0.3],
    ],
    tail: [
      [0, 0.25, SWING],
      [0.2, 0.55, SNAP],
      [0.5, -0.15, SWING],
      [0.75, 0.4, SWING],
      [1, 0.25],
    ],
    frontLeg1: [[0, -0.45]],
    frontLeg2: [
      [0, -0.45, SWING],
      [0.25, -0.9, HEAVE],
      [0.45, 0.3, SWING],
      [0.62, -0.45],
    ],
    backLeg1: [[0, 0.25]],
    backLeg2: [[0, 0.28]],
  },
  y: {
    body: [
      [0, 3.5, SWING],
      [0.5, 4.2, SWING],
      [1, 3.5],
    ],
  },
  show: {
    frontLeg2: [
      [0, 'straightLeg'],
      [0.12, 'bentLeg'],
      [0.6, 'straightLeg'],
    ],
  },
  cues: [
    [0.45, 'paw'],
    [0.5, 'snort'],
  ],
};

/** Dizzy: the head circles, the body sways a beat behind it and the knees give. */
const DIZZY: PonyMoveKeys = {
  duration: 1.6,
  rotate: {
    head: [
      [0, 0, SWING],
      [0.25, 0.14, SWING],
      [0.5, 0, SWING],
      [0.75, -0.14, SWING],
      [1, 0],
    ],
    body: [
      [0, -0.04, SWING],
      [0.5, 0.04, SWING],
      [1, -0.04],
    ],
    tail: [
      [0, -0.25, SWING],
      [0.5, -0.18, SWING],
      [1, -0.25],
    ],
    frontLeg1: [
      [0, -0.1, SWING],
      [0.5, 0.06, SWING],
      [1, -0.1],
    ],
    frontLeg2: [
      [0, 0.06, SWING],
      [0.5, -0.1, SWING],
      [1, 0.06],
    ],
    backLeg1: [
      [0, 0.06, SWING],
      [0.5, -0.06, SWING],
      [1, 0.06],
    ],
    backLeg2: [
      [0, -0.06, SWING],
      [0.5, 0.08, SWING],
      [1, -0.06],
    ],
  },
  x: {
    head: [
      [0, 3, SWING],
      [0.25, 0, SWING],
      [0.5, -3, SWING],
      [0.75, 0, SWING],
      [1, 3],
    ],
    body: [
      [0, -3, SWING],
      [0.5, 3, SWING],
      [1, -3],
    ],
  },
  y: {
    body: [
      [0, -0.5, SWING],
      [0.35, 1, SWING],
      [0.5, 0, SWING],
      [0.85, 1, SWING],
      [1, -0.5],
    ],
  },
  show: { head: [[0, 'face:spiral']] },
};

/** Exhausted: slumped on bent knees, head hanging, each gasp a quick lift and a long sag. */
const EXHAUSTED: PonyMoveKeys = {
  duration: 2.2,
  rotate: {
    body: [
      [0, 0.06, SNAP],
      [0.25, 0.03, SWING],
      [1, 0.06],
    ],
    head: [
      [0, 0.42, SNAP],
      [0.3, 0.3, SWING],
      [1, 0.42],
    ],
    tail: [
      [0, -0.14, SWING],
      [0.4, -0.1, SWING],
      [1, -0.14],
    ],
    frontLeg1: [[0, -0.05]],
    frontLeg2: [[0, -0.08]],
    backLeg1: [[0, 0.1]],
    backLeg2: [[0, 0.12]],
  },
  y: {
    body: [
      [0, 3, SNAP],
      [0.25, 1.5, SWING],
      [1, 3],
    ],
    head: [
      [0, 7, SNAP],
      [0.3, 4, SWING],
      [1, 7],
    ],
  },
  show: {
    head: [[0, 'face:wail']],
    frontLeg1: [[0, 'bentLeg']],
    frontLeg2: [[0, 'bentLeg']],
  },
  cues: [[0.05, 'pant']],
};

/** The pony's moves by name, for playClip. */
export const PONY_MOVES = {
  breathe: ponyClip(BREATHE),
  gallop: ponyClip(GALLOP),
  stagger: PONY_ACTS.stagger,
  rampage: ponyClip(RAMPAGE),
  victory: PONY_ACTS.victory,
  dizzy: ponyClip(DIZZY),
  exhausted: ponyClip(EXHAUSTED),
  taunt: PONY_ACTS.taunt,
} satisfies Record<string, ClipDef>;

/** One move's name. */
export type PonyMove = keyof typeof PONY_MOVES;

/** The moves that loop for as long as they play; the rest play once and hold their last pose. */
export const PONY_LOOPING: ReadonlySet<PonyMove> = new Set<PonyMove>([
  'breathe',
  'gallop',
  'rampage',
  'dizzy',
  'exhausted',
]);
