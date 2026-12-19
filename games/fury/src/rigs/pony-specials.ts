import type { ClipDef } from '../../../../packages/rig/src/index';
import type { SpecialId } from '../sim/types/special';
import { CAVALRY } from './pony-cavalry';
import { REVUE } from './pony-revue';
import { PONY_ORBITAL } from './pony-orbital';
import {
  HEAVE,
  OVERSHOOT,
  type PonyMoveKeys,
  ponyClip,
  SNAP,
  SWING,
} from './pony-keys';

/** Fraction of Assquake at which the arse meets the soil. */
export const ASSQUAKE_DROP = 39 / 84;

/**
 * Assquake. The knees fold through takeoff, then fly out of the way.
 * The arse touches down at tick 39, the cheeks catch up two ticks later.
 */
const SLAM: PonyMoveKeys = {
  duration: 0.7,
  y: {
    body: [
      [0, 4, SNAP],
      [0.24, -78, HEAVE],
      [ASSQUAKE_DROP, 16],
      [43 / 84, 16, SNAP],
      [0.61, -22, HEAVE],
      [0.8, 0, OVERSHOOT],
      [1, 0],
    ],
    head: [
      [0, 6, SWING],
      [0.25, -7, HEAVE],
      [41 / 84, 12, SNAP],
      [0.72, -5, SWING],
      [1, 0],
    ],
    torso: [
      [0, 0],
      [0.44, 0, SNAP],
      [0.47, 4, OVERSHOOT],
      [0.62, 0],
    ],
  },
  rotate: {
    body: [
      [0, 0.09, SWING],
      [0.26, -0.86, SWING],
      [ASSQUAKE_DROP, -0.53],
      [43 / 84, -0.5, SNAP],
      [0.66, 0.22, SWING],
      [0.81, -0.07, SWING],
      [1, 0],
    ],
    head: [
      [0, 0.18, SNAP],
      [0.23, 0.67, HEAVE],
      [0.45, 0.21, SNAP],
      [0.52, 0.98, SWING],
      [0.71, -0.33, SWING],
      [1, 0],
    ],
    tail: [
      [0, -0.33, SNAP],
      [0.18, 0.08, SWING],
      [0.39, 1.23, HEAVE],
      [0.54, 0.84, SNAP],
      [0.66, -0.57, SWING],
      [1, 0],
    ],
    backLeg1: [
      [0, 0.3, SNAP],
      [0.19, -0.9, HEAVE],
      [0.4, 2.37],
      [0.53, 2.33, SWING],
      [0.76, -0.41, SWING],
      [1, 0],
    ],
    backLeg2: [
      [0, -0.54, SNAP],
      [0.22, -1.25, HEAVE],
      [0.43, 2.05],
      [0.52, 2.08, SWING],
      [0.73, 0.38, SWING],
      [1, 0],
    ],
    frontLeg1: [
      [0, 0.6, SNAP],
      [0.24, -0.35, SWING],
      [0.41, -1.52, SWING],
      [0.68, -0.41, SWING],
      [1, 0],
    ],
    frontLeg2: [
      [0, -0.45, SNAP],
      [0.26, 0.49, HEAVE],
      [0.44, -0.99, SWING],
      [0.64, 0.82, OVERSHOOT],
      [1, 0],
    ],
  },
  show: {
    head: [
      [0, 'face:strain'],
      [0.24, 'face:smirk'],
      [ASSQUAKE_DROP, 'face:wail'],
      [0.74, 'face:spiral'],
    ],
    backLeg1: [
      [0, 'bentLeg'],
      [0.31, 'straightLeg'],
    ],
    backLeg2: [
      [0, 'bentLeg'],
      [0.35, 'straightLeg'],
    ],
    frontLeg2: [
      [0, 'bentLeg'],
      [0.38, 'straightLeg'],
      [0.59, 'bentLeg'],
      [0.79, 'straightLeg'],
    ],
  },
};

/** Dung Fu. Kick both ways, hold a ridiculous crane stance, parry the returning balls. */
const CRANE: PonyMoveKeys = {
  duration: 0.95,
  x: {
    body: [
      [0, -9, SNAP],
      [0.14, 8, SWING],
      [0.35, -10, SWING],
      [0.58, -5, HEAVE],
      [0.76, 18, SNAP],
      [1, 0],
    ],
    head: [
      [0, 3, SWING],
      [0.26, -8, SWING],
      [0.61, -6, HEAVE],
      [0.79, 6, SWING],
      [1, 0],
    ],
  },
  y: {
    body: [
      [0, -14, SNAP],
      [0.16, -41, HEAVE],
      [0.38, -15, SWING],
      [0.61, -20, HEAVE],
      [89 / 114, -34, SWING],
      [1, 0],
    ],
    head: [
      [0, -7, SWING],
      [0.25, -9, SWING],
      [0.58, -2, SNAP],
      [0.76, -13, SWING],
      [1, 0],
    ],
  },
  rotate: {
    body: [
      [0, 0.37, SNAP],
      [0.22, -0.58, SWING],
      [0.48, -0.37, SWING],
      [0.65, -0.25, HEAVE],
      [89 / 114, 0.22, OVERSHOOT],
      [1, 0],
    ],
    head: [
      [0, -0.76, SWING],
      [0.24, 0.38, SWING],
      [0.53, 0.2, HEAVE],
      [0.8, -0.44, SWING],
      [1, 0],
    ],
    tail: [
      [0, 0.78, SNAP],
      [0.19, -0.53, SWING],
      [0.48, 0.25, SWING],
      [0.69, -0.37, SNAP],
      [0.81, 0.87, SWING],
      [1, 0],
    ],
    backLeg1: [
      [0, 1.27, SWING],
      [0.21, -0.3, SNAP],
      [0.37, 0.33, SWING],
      [0.63, 0.47, SNAP],
      [0.78, 0.92, SWING],
      [1, 0],
    ],
    backLeg2: [
      [0, 1.48, HEAVE],
      [0.17, -0.72, SWING],
      [0.41, -0.59, SWING],
      [0.61, -0.33, HEAVE],
      [0.78, 1.51, OVERSHOOT],
      [1, 0],
    ],
    frontLeg1: [
      [0, -1.26, SNAP],
      [0.19, 0.65, SWING],
      [0.36, -1.19, SWING],
      [0.64, -0.97, HEAVE],
      [0.8, 0.21, SWING],
      [1, 0],
    ],
    frontLeg2: [
      [0, -0.41, SNAP],
      [0.18, -1.3, HEAVE],
      [0.36, 0.62, SWING],
      [0.64, 0.42, HEAVE],
      [89 / 114, -1.42, OVERSHOOT],
      [1, 0],
    ],
  },
  show: {
    head: [
      [0, 'face:feral'],
      [0.31, 'face:bubble'],
      [0.7, 'face:cackle'],
    ],
    backLeg2: [
      [0, 'straightLeg'],
      [0.14, 'bentLeg'],
      [0.7, 'straightLeg'],
    ],
    frontLeg2: [
      [0, 'bentLeg'],
      [0.13, 'straightLeg'],
      [0.32, 'bentLeg'],
      [0.69, 'straightLeg'],
    ],
  },
};

/** The Meat Copter banks and pedals frantically to keep the rotors aloft. */
const PEDAL = [
  [0, 0.4, SNAP],
  [0.16, 1.4, SWING],
  [0.31, -0.48, SWING],
  [0.48, 1.25, SWING],
  [0.64, -0.61, SWING],
  [0.8, 1.41, SWING],
  [0.94, -0.27, SWING],
  [1, 0],
] as const;

function pedal(near: boolean, turn: number) {
  return PEDAL.map(([at, angle, curve]) => {
    const swing = near || at === 1 ? angle : 0.9 - angle;
    return [at, turn * swing, curve] as const;
  });
}

const ROTOR: PonyMoveKeys = {
  duration: 1.3,
  y: {
    body: [
      [0, 3, SNAP],
      [0.22, -53, SWING],
      [0.51, -35, SWING],
      [0.76, -54, HEAVE],
      [0.95, 1, SWING],
      [1, 0],
    ],
    head: [
      [0, 7, SNAP],
      [0.23, -7, SWING],
      [0.55, 4, SWING],
      [0.82, -6, HEAVE],
      [0.96, 8, SNAP],
      [1, 0],
    ],
  },
  rotate: {
    body: [
      [0, 0.05, SNAP],
      [0.18, -0.34, SWING],
      [0.4, 0.34, SWING],
      [0.64, -0.32, SWING],
      [0.84, 0.31, SWING],
      [1, 0],
    ],
    head: [
      [0, 0.19, SNAP],
      [0.16, -0.21, SWING],
      [0.34, -0.49, SWING],
      [0.58, 0.44, SWING],
      [0.82, -0.44, HEAVE],
      [0.96, 0.38, SNAP],
      [1, 0],
    ],
    tail: [
      [0, -0.26, SNAP],
      [0.18, 0.82, SWING],
      [0.39, -0.61, SWING],
      [0.65, 0.96, SWING],
      [0.85, -0.53, OVERSHOOT],
      [1, 0],
    ],
    backLeg1: pedal(true, 1),
    backLeg2: pedal(false, 1),
    frontLeg1: pedal(false, -1),
    frontLeg2: pedal(true, -1),
  },
  show: {
    head: [
      [0, 'face:strain'],
      [0.16, 'face:feral'],
      [0.46, 'face:cackle'],
      [0.8, 'face:spiral'],
    ],
    backLeg2: [
      [0, 'bentLeg'],
      [0.28, 'straightLeg'],
      [0.43, 'bentLeg'],
      [0.59, 'straightLeg'],
      [0.78, 'bentLeg'],
      [0.94, 'straightLeg'],
    ],
    frontLeg2: [
      [0, 'straightLeg'],
      [0.23, 'bentLeg'],
      [0.4, 'straightLeg'],
      [0.56, 'bentLeg'],
      [0.74, 'straightLeg'],
    ],
  },
};

/** The earned attacks, keyed to the simulation's start and duration. */
export const PONY_SPECIALS = {
  quake: ponyClip(SLAM),
  dung: ponyClip(CRANE),
  copter: ponyClip(ROTOR),
  ...CAVALRY,
  ...REVUE,
  orbital: PONY_ORBITAL,
} satisfies Record<SpecialId, ClipDef>;
