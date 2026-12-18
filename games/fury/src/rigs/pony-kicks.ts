import type { Side } from '../sim/types/types';
import {
  HEAVE,
  OVERSHOOT,
  type PonyMoveKeys,
  ponyClip,
  SNAP,
  SWING,
} from './pony-keys';

/** The forehoof punches below the chin. The rear leg can swing steeper. */
const HIND = {
  lead: 'backLeg2',
  trail: 'backLeg1',
  angle: 1.34,
  down: 1,
  tail: [0.89, -0.37, 0.12],
} as const;
const FORE = {
  lead: 'frontLeg2',
  trail: 'frontLeg1',
  angle: 1.15,
  down: 7,
  tail: [-0.69, 0.44, -0.13],
} as const;
const PAIR = { [-1]: HIND, 1: FORE };

/**
 * Each leg pair stays independent. The near hoof already connects on the
 * first key. The other catches up while it folds, so a repeated tap can
 * throw a fresh punch even before both have returned to the ground.
 */
function strike(side: Side, style: 'jab' | 'hook' | 'miss' | 'lift') {
  const { lead, trail, angle, down } = PAIR[side];
  const turn = -side;
  const air = style === 'lift';
  const big = style === 'hook';
  const lost = style === 'miss';
  const aim = angle + (air ? 0.39 : 0);
  const reach = big || air ? 9 : 5;
  return ponyClip({
    duration: 0.25,
    rotate: {
      [lead]: [
        [0, turn * aim, SNAP],
        [0.13, turn * (aim + (big ? 0.23 : 0.1)), HEAVE],
        [0.29, turn * (lost ? 1.81 : 0.75), SNAP],
        [0.51, turn * (lost ? -0.64 : -0.31), SWING],
        [0.78, turn * 0.1, SWING],
        [1, 0],
      ],
      [trail]: [
        [0, turn * (big ? 0.83 : 0.48), SWING],
        [0.22, turn * (lost ? -0.48 : aim - 0.07), HEAVE],
        [0.46, turn * (lost ? 0.9 : 0.32), SNAP],
        [0.71, turn * -0.24, SWING],
        [1, 0],
      ],
    },
    x: {
      [lead]: [
        [0, side * 4, SNAP],
        [0.15, side * reach, SWING],
        [0.54, -side * 6, SWING],
        [1, 0],
      ],
      [trail]: [
        [0, -side * 3, SNAP],
        [0.2, side * 7, SWING],
        [0.66, -side * 3, SWING],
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

/**
 * The upper body lunges after the impact. A foreleg punch throws the
 * chin back to clear the knee. Bucking instead tips the pony onto its
 * front feet, the mane trailing the recoil.
 */
function recoil(side: Side, high: boolean) {
  const rear = side === -1;
  const tip = -side * (high ? 0.56 : 0.31);
  const rise = high ? 27 : 14;
  const { lead, trail } = rear ? FORE : HIND;
  const tail = PAIR[side].tail;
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
        [0.1, rear ? -0.59 : 0.03, SNAP],
        [0.38, rear ? 0.09 : 0.49, SWING],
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
        [0, side * 5, SNAP],
        [0.16, side * 16, SWING],
        [0.57, -side * 4, SWING],
        [1, 0],
      ],
      head: [
        [0, -side * 4, SWING],
        [0.24, -side * 8, SWING],
        [0.49, side * 3, SWING],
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
        [0, rear ? -1 : -10, SNAP],
        [0.21, rear ? 7 : -12, HEAVE],
        [0.49, rear ? -5 : 6, SWING],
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

/** Two taps together lift all four feet. The rump hits first on the way down. */
const SPLITS: PonyMoveKeys = {
  duration: 0.3,
  rotate: {
    body: [
      [0, 0, SNAP],
      [0.24, -0.13, SWING],
      [0.67, 0.07, SWING],
      [1, 0],
    ],
    head: [
      [0, -0.07, SNAP],
      [0.28, -0.46, HEAVE],
      [0.71, 0.25, OVERSHOOT],
      [1, 0],
    ],
    tail: [
      [0, 0.22, SNAP],
      [0.31, 1.02, SWING],
      [0.7, -0.24, SWING],
      [1, 0],
    ],
  },
  y: {
    body: [
      [0, -8, SNAP],
      [0.3, -39, HEAVE],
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
};

/** Every third perfect combo beat and a fired weapon get a flying dropkick. */
function dropkick(side: Side) {
  const brace = side === -1 ? FORE : HIND;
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
        [0.16, side * 21, SWING],
        [0.59, -side * 6, SWING],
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

/** Combat clips. The kick on either side can interrupt its own recovery independently. */
export const PONY_KICKS = {
  buck: recoil(-1, false),
  uppercut: recoil(1, false),
  skyBuck: recoil(-1, true),
  skyPunch: recoil(1, true),
  splits: ponyClip(SPLITS),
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
