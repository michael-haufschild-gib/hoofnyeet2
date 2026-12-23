/**
 * The pony's one-shot moves, each played once and held on its last pose:
 * the stagger when hit, the victory rear and the taunt.
 */

import {
  EARLY_SWEEP,
  HEAVE,
  LATE_SWEEP,
  OVERSHOOT,
  type PonyMoveKeys,
  ponyClip,
  SNAP,
  SWING,
} from './pony-keys';

/**
 * Hit from behind: shoved forward, the hind hooves dragging and the front
 * ones stumbling out ahead, the head whipping back and the tail flung
 * forward, then rocking back past standing and settling.
 */
const STAGGER: PonyMoveKeys = {
  duration: 0.8,
  rotate: {
    body: [
      [0, 0, SNAP],
      [0.1, 0.04, SWING],
      [0.38, -0.06, SWING],
      [0.6, 0.02, SWING],
      [0.82, 0],
    ],
    head: [
      [0, 0, SNAP],
      [0.12, -0.45, SWING],
      [0.4, 0.18, SWING],
      [0.62, -0.06, SWING],
      [0.88, 0],
    ],
    tail: [
      [0, 0, SNAP],
      [0.12, -0.75, SWING],
      [0.4, 0.35, SWING],
      [0.64, -0.12, SWING],
      [0.9, 0],
    ],
    frontLeg1: [
      [0, 0, SNAP],
      [0.14, -0.4, SWING],
      [0.45, 0.08, SWING],
      [0.7, 0],
    ],
    frontLeg2: [
      [0, 0, SNAP],
      [0.17, -0.5, SWING],
      [0.47, 0.06, SWING],
      [0.72, 0],
    ],
    backLeg1: [
      [0, 0, SNAP],
      [0.1, 0.25, SWING],
      [0.38, -0.08, SWING],
      [0.6, 0],
    ],
    backLeg2: [
      [0, 0, SNAP],
      [0.1, 0.25, SWING],
      [0.38, -0.08, SWING],
      [0.62, 0],
    ],
  },
  x: {
    body: [
      [0, 0, SNAP],
      [0.1, 14, SWING],
      [0.38, -4, SWING],
      [0.6, 1, SWING],
      [0.82, 0],
    ],
  },
  y: {
    body: [
      [0, 0, SNAP],
      [0.1, 1.8, SWING],
      [0.38, 0.3, SWING],
      [0.62, 0],
    ],
  },
  cues: [[0.17, 'stumble']],
};

/** A blow to the nose sits the pony back over its heels before the forefeet scrabble for the floor. */
const HEAD_ON: PonyMoveKeys = {
  ...STAGGER,
  rotate: {
    ...STAGGER.rotate,
    head: [
      [0, 0, SNAP],
      [0.13, -0.57, SWING],
      [0.32, 0.36, SWING],
      [0.59, -0.08, SWING],
      [0.9, 0],
    ],
    backLeg2: [
      [0, 0, SNAP],
      [0.1, 0.66, SWING],
      [0.35, -0.22, SWING],
      [0.69, 0],
    ],
    frontLeg2: [
      [0, 0, SNAP],
      [0.11, 0.68, SWING],
      [0.37, -0.58, SWING],
      [0.7, 0],
    ],
  },
  x: {
    body: [
      [0, 0, SNAP],
      [0.09, -18, SWING],
      [0.37, 4, SWING],
      [0.6, -1, SWING],
      [0.81, 0],
    ],
  },
  show: {
    frontLeg2: [
      [0, 'bentLeg'],
      [0.36, 'straightLeg'],
    ],
  },
};

// Head and tail lead the turn, then unwind as the shoulders catch up.
const FLICK = [0.11, 0, 0.22, 1.4] as const;

/**
 * Victory: a crouch on bent knees to gather, then up on the hind legs
 * pawing the air with a grin, and down onto the forehooves with a stomp
 * that rocks through and settles.
 */
const VICTORY: PonyMoveKeys = {
  duration: 1.8,
  rotate: {
    body: [
      [0, 0, SWING],
      [0.11, 0.05, LATE_SWEEP],
      [0.28, -0.8, SWING],
      [0.36, -0.72, SWING],
      [0.62, -0.75, HEAVE],
      [0.78, 0.08, SWING],
      [0.88, -0.03, SWING],
      [1, 0],
    ],
    head: [
      [0, 0, SWING],
      [0.11, 0.1, FLICK],
      [0.3, 0.45, SWING],
      [0.4, 0.25, SWING],
      [0.62, 0.35, FLICK],
      [0.8, -0.12, SWING],
      [0.9, 0.04, SWING],
      [1, 0],
    ],
    tail: [
      [0, 0, SWING],
      [0.12, -0.1, FLICK],
      [0.32, 0.95, SWING],
      [0.45, 0.75, SWING],
      [0.62, 0.85, FLICK],
      [0.8, -0.3, SWING],
      [0.92, 0.1, SWING],
      [1, 0],
    ],
    frontLeg1: [
      [0, 0, SWING],
      [0.11, -0.05, EARLY_SWEEP],
      [0.3, -0.7, SWING],
      [0.4, -1.3, SWING],
      [0.5, -0.7, SWING],
      [0.6, -1.2, SWING],
      [0.72, -0.4, SNAP],
      [0.8, 0.08, SWING],
      [1, 0],
    ],
    frontLeg2: [
      [0, 0, SWING],
      [0.11, -0.05, EARLY_SWEEP],
      [0.3, -1.3, SWING],
      [0.4, -0.7, SWING],
      [0.5, -1.3, SWING],
      [0.6, -0.8, SWING],
      [0.72, -0.5, SNAP],
      [0.8, 0.06, SWING],
      [1, 0],
    ],
    // Both heels counter the little rock forward at the top of the rear.
    backLeg1: [
      [0, 0, SWING],
      [0.11, -0.05, LATE_SWEEP],
      [0.28, 0.85, SWING],
      [0.36, 0.73, SWING],
      [0.62, 0.78, HEAVE],
      [0.78, 0, SWING],
      [1, 0],
    ],
    backLeg2: [
      [0, 0, SWING],
      [0.11, -0.05, LATE_SWEEP],
      [0.28, 1.25, SWING],
      [0.36, 1.13, SWING],
      [0.62, 1.2, HEAVE],
      [0.78, 0, SWING],
      [1, 0],
    ],
  },
  x: {
    body: [
      [0, 0, SWING],
      [0.11, 0, [0.52, 0, 0.91, 0.8]],
      [0.28, -12, SWING],
      [0.62, -12, HEAVE],
      [0.78, 0, SWING],
      [1, 0],
    ],
  },
  y: {
    body: [
      [0, 0, SWING],
      [0.11, 3, SWING],
      [0.28, -22, SWING],
      [0.36, -20, SWING],
      [0.62, -21, HEAVE],
      [0.78, 0.5, SWING],
      [0.88, -1, SWING],
      [1, 0],
    ],
  },
  show: {
    head: [
      [0, 'head'],
      [0.11, 'face:grin'],
    ],
    frontLeg1: [
      [0, 'straightLeg'],
      [0.04, 'bentLeg'],
      [0.74, 'straightLeg'],
    ],
    frontLeg2: [
      [0, 'straightLeg'],
      [0.04, 'bentLeg'],
      [0.74, 'straightLeg'],
    ],
  },
  cues: [
    [0.3, 'rear'],
    [0.78, 'stomp'],
  ],
};

/**
 * Taunt: shades on, a dip, a cheeky rump wiggle at the enemy with the tail
 * swishing a moment behind, a stamp and a snooty toss of the head.
 */
const TAUNT: PonyMoveKeys = {
  duration: 1.4,
  rotate: {
    body: [
      [0, 0, SWING],
      [0.1, 0.03, SNAP],
      [0.25, -0.08, SWING],
      [0.4, 0.05, SWING],
      [0.55, -0.08, SWING],
      [0.7, 0, SWING],
      [1, 0],
    ],
    tail: [
      [0, 0, SWING],
      [0.14, 0.2, SNAP],
      [0.3, -0.55, SWING],
      [0.45, 0.6, SWING],
      [0.6, -0.55, SWING],
      [0.76, 0.3, SWING],
      [0.9, -0.05, SWING],
      [1, 0],
    ],
    head: [
      [0, 0, SWING],
      [0.1, 0.12, SWING],
      [0.62, 0.08, HEAVE],
      [0.76, -0.32, OVERSHOOT],
      [0.9, -0.22, SWING],
      [1, 0],
    ],
    backLeg2: [
      [0, 0, SWING],
      [0.6, 0, HEAVE],
      [0.7, 0.5, HEAVE],
      [0.76, 0, SWING],
      [1, 0],
    ],
  },
  x: {
    body: [
      [0, 0, SWING],
      [0.25, -4, SWING],
      [0.4, 3, SWING],
      [0.55, -4, SWING],
      [0.7, 0],
    ],
  },
  y: {
    body: [
      [0, 0, SWING],
      [0.1, 1, SNAP],
      [0.25, -0.5, SWING],
      [0.4, 0, SWING],
      [1, 0],
    ],
  },
  show: {
    head: [
      [0, 'head'],
      [0.08, 'face:shades'],
    ],
  },
  cues: [
    [0.76, 'stamp'],
    [0.78, 'snort'],
  ],
};

/** The one-shot moves as clips. */
export const PONY_ACTS = {
  stagger: ponyClip(STAGGER),
  headOn: ponyClip(HEAD_ON),
  victory: ponyClip(VICTORY),
  taunt: ponyClip(TAUNT),
};
