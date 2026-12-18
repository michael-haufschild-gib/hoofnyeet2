import type { Side } from '../sim/types/types';
import {
  HEAVE,
  OVERSHOOT,
  type PonyMoveKeys,
  ponyClip,
  SNAP,
  SWING,
} from './pony-keys';

/** Both controls buck with the same pair, in the pony's own axes. */
const HIND = { lead: 'backLeg2', trail: 'backLeg1' } as const;
const FORE = { lead: 'frontLeg2', trail: 'frontLeg1' } as const;
const SWEEP = {
  [-1]: { angle: 1.34, down: 1, lift: 0.39 },
  1: { angle: 1.47, down: 4, lift: 0.22 },
};

/** Yeet flicks up at the ankle. Hoof drives straight through the victim. */
function strike(side: Side, style: 'jab' | 'hook' | 'miss' | 'lift') {
  const { lead, trail } = HIND;
  const { angle, down, lift } = SWEEP[side];
  const air = style === 'lift';
  const big = style === 'hook';
  const lost = style === 'miss';
  const aim = angle + (air ? lift : 0);
  const reach = big || air ? 9 : 5;
  return ponyClip({
    duration: 0.25,
    rotate: {
      [lead]: [
        [0, aim, SNAP],
        [0.13, aim + (big ? 0.23 : 0.1), HEAVE],
        [0.29, lost ? 1.81 : 0.75, SNAP],
        [0.51, lost ? -0.64 : -0.31, SWING],
        [0.78, 0.1, SWING],
        [1, 0],
      ],
      [trail]: [
        [0, big ? 0.83 : 0.48, SWING],
        [0.22, lost ? -0.48 : aim - 0.07, HEAVE],
        [0.46, lost ? 0.9 : 0.32, SNAP],
        [0.71, -0.24, SWING],
        [1, 0],
      ],
    },
    x: {
      [lead]: [
        [0, -4, SNAP],
        [0.15, -reach, SWING],
        [0.54, 6, SWING],
        [1, 0],
      ],
      [trail]: [
        [0, 3, SNAP],
        [0.2, -7, SWING],
        [0.66, 3, SWING],
        [1, 0],
      ],
    },
    y: {
      [lead]: [
        [0, down, SWING],
        [0.25, down, SNAP],
        [0.45, -5, SWING],
        [1, 0],
      ],
    },
    show: {
      [lead]: [
        [0, 'straightLeg'],
        [lost ? 0.4 : 0.29, 'bentLeg'],
        [0.68, 'straightLeg'],
      ],
      [trail]: [
        [0, 'bentLeg'],
        [0.12, 'straightLeg'],
        [0.41, 'bentLeg'],
        [0.82, 'straightLeg'],
      ],
    },
  });
}

/** The weight travels over the front feet and the head counter-rotates. */
function recoil(side: Side, high: boolean) {
  const hoof = side === -1;
  const tip = (high ? 0.56 : 0.31) * (hoof ? 1 : 1.18);
  const rise = high ? 27 : 14;
  const { lead, trail } = FORE;
  const tail = hoof
    ? ([0.89, -0.37, 0.12] as const)
    : ([1.12, -0.58, 0.19] as const);
  return ponyClip({
    duration: 0.3,
    rotate: {
      body: [
        [0, tip * 0.43, SNAP],
        [0.17, tip, SWING],
        [0.53, -tip * 0.21, SWING],
        [0.76, tip * 0.09, SWING],
        [1, 0],
      ],
      head: [
        [0, -tip, HEAVE],
        [0.1, hoof ? -0.59 : -0.76, SNAP],
        [0.38, hoof ? 0.09 : 0.39, SWING],
        [0.65, -0.13, SWING],
        [1, 0],
      ],
      tail: [
        [0, 0, SNAP],
        [0.23, tail[0], SWING],
        [0.54, tail[1], SWING],
        [0.8, tail[2], SWING],
        [1, 0],
      ],
      [lead]: [
        [0, -tip * 0.5, SNAP],
        [0.19, -tip * 1.2, SWING],
        [0.51, tip * 0.35, SWING],
        [1, 0],
      ],
      [trail]: [
        [0, 0, SNAP],
        [0.24, tip * 0.88, SWING],
        [0.51, -tip * 0.5, SWING],
        [1, 0],
      ],
    },
    x: {
      body: [
        [0, -5, SNAP],
        [0.16, -16, SWING],
        [0.57, 4, SWING],
        [1, 0],
      ],
      head: [
        [0, 4, SWING],
        [0.24, 8, SWING],
        [0.49, -3, SWING],
        [1, 0],
      ],
    },
    y: {
      body: [
        [0, -rise * 0.5, SNAP],
        [0.15, -rise, HEAVE],
        [0.46, -2, SWING],
        [0.7, -3, SWING],
        [1, 0],
      ],
      head: [
        [0, hoof ? -1 : -8, SNAP],
        [0.21, hoof ? 7 : 2, HEAVE],
        [0.49, hoof ? -5 : 4, SWING],
        [1, 0],
      ],
    },
    show: {
      [trail]: [
        [0, 'bentLeg'],
        [0.36, 'straightLeg'],
      ],
    },
  });
}

/** Facing into the turn, tuck both front knees and split the hind legs below the lifted rump. */
const SPLITS: PonyMoveKeys = {
  duration: 0.3,
  rotate: {
    body: [
      [0, -0.81, SNAP],
      [0.2, -1.04, HEAVE],
      [0.42, -0.85, SWING],
      [0.73, 0.08, OVERSHOOT],
      [1, 0],
    ],
    head: [
      [0, 0.54, SNAP],
      [0.28, 0.26, HEAVE],
      [0.71, 0.25, OVERSHOOT],
      [1, 0],
    ],
    tail: [
      [0, 0.82, SNAP],
      [0.31, 1.46, SWING],
      [0.7, -0.24, SWING],
      [1, 0],
    ],
    frontLeg1: [
      [0, 0.87, SNAP],
      [0.28, 1.44, SWING],
      [0.71, -0.45, SWING],
      [1, 0],
    ],
    frontLeg2: [
      [0, 0.89, SNAP],
      [0.28, 0.71, SWING],
      [0.7, -0.41, SWING],
      [1, 0],
    ],
  },
  x: {
    body: [
      [0, 16, SNAP],
      [0.24, 14, HEAVE],
      [0.62, -4, SWING],
      [1, 0],
    ],
  },
  y: {
    body: [
      [0, -25, SNAP],
      [0.28, -49, HEAVE],
      [0.66, 0, SNAP],
      [0.81, -4, SWING],
      [1, 0],
    ],
    head: [
      [0, -9, SWING],
      [0.32, -13, HEAVE],
      [0.68, 6, OVERSHOOT],
      [1, 0],
    ],
  },
  show: {
    frontLeg1: [
      [0, 'bentLeg'],
      [0.52, 'straightLeg'],
    ],
    frontLeg2: [
      [0, 'bentLeg'],
      [0.62, 'straightLeg'],
    ],
  },
};

const SCISSORS: PonyMoveKeys = {
  duration: 0.25,
  rotate: {
    backLeg2: [
      [0, 2.36, SNAP],
      [0.22, 2.65, SWING],
      [0.48, 1.57, HEAVE],
      [0.82, -0.21, SWING],
      [1, 0],
    ],
    backLeg1: [
      [0, -0.74, SNAP],
      [0.22, -0.58, SWING],
      [0.48, 0.2, HEAVE],
      [0.82, -0.03, SWING],
      [1, 0],
    ],
  },
  show: {
    backLeg1: [
      [0, 'straightLeg'],
      [0.41, 'bentLeg'],
      [0.82, 'straightLeg'],
    ],
    backLeg2: [
      [0, 'straightLeg'],
      [0.37, 'bentLeg'],
      [0.72, 'straightLeg'],
    ],
  },
};

/** Every third perfect combo beat and a fired weapon get a flying dropkick. */
function dropkick(side: Side) {
  const brace = FORE;
  return ponyClip({
    duration: 0.34,
    rotate: {
      body: [
        [0, side * 0.11, SNAP],
        [0.21, -side * 0.23, SWING],
        [0.54, side * 0.31, SWING],
        [0.81, -side * 0.08, SWING],
        [1, 0],
      ],
      head: [
        [0, -0.24, SNAP],
        [0.33, -0.61, HEAVE],
        [0.62, 0.4, OVERSHOOT],
        [1, 0],
      ],
      tail: [
        [0, -0.23, SNAP],
        [0.31, 1.12, SWING],
        [0.7, -0.37, OVERSHOOT],
        [1, 0],
      ],
      [brace.lead]: [
        [0, 0, SNAP],
        [0.27, -side * 0.94, SWING],
        [0.57, side * 0.56, SNAP],
        [1, 0],
      ],
      [brace.trail]: [
        [0, 0, SWING],
        [0.28, side * 1.19, SWING],
        [0.58, -side * 0.42, SWING],
        [1, 0],
      ],
    },
    x: {
      body: [
        [0, 0, SNAP],
        [0.16, side === -1 ? -21 : -26, SWING],
        [0.59, 6, SWING],
        [1, 0],
      ],
    },
    y: {
      body: [
        [0, -4, SNAP],
        [0.27, -34, HEAVE],
        [0.65, -1, SNAP],
        [0.77, -5, SWING],
        [1, 0],
      ],
      head: [
        [0, -6, SNAP],
        [0.29, -11, SWING],
        [0.69, 7, SWING],
        [1, 0],
      ],
    },
    show: {
      [brace.lead]: [
        [0, 'bentLeg'],
        [0.53, 'straightLeg'],
      ],
    },
  });
}

/** Combat clips. The near hind hoof leads each new kick out of the turn. */
export const PONY_KICKS = {
  buck: recoil(-1, false),
  yeetBuck: recoil(1, false),
  skyBuck: recoil(-1, true),
  yeetLift: recoil(1, true),
  splits: ponyClip(SPLITS),
  scissors: ponyClip(SCISSORS),
  flyingHoof: dropkick(-1),
  flyingYeet: dropkick(1),
  hoof: strike(-1, 'jab'),
  hoofHook: strike(-1, 'hook'),
  hoofMiss: strike(-1, 'miss'),
  hoofHigh: strike(-1, 'lift'),
  yeet: strike(1, 'jab'),
  yeetHook: strike(1, 'hook'),
  yeetMiss: strike(1, 'miss'),
  yeetHigh: strike(1, 'lift'),
};
