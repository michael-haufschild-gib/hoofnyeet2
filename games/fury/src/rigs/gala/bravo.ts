import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { EARLY_SWEEP, HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const bell: PlayerPlan = {
  id: 'bell',
  facing: -1,
  contact: ['brass', -33, 4],
  cycle: { period: 0.4 },
  joints: [
    ['brass', 'root', 0, -3, 7, 87, 1],
    ['grip', 'brass', 1, 21, -23, 48, 0, [81, 226]],
    ['clapper', 'brass', 2, -2, 8, 50, 2, [186, 99]],
    ['eyes', 'brass', 3, -8, -9, 53, 3, [145, 185], 0.31],
  ],
  run: [
    springboard(9),
    hinge('brass', [0, -0.12], [0.51, 0.37], [0.84, -0.17], [1, -0.12]),
    hinge('grip', [0, 0.01], [0.4, -0.36], [0.67, 0.33], [1, 0.01]),
    hinge(
      'clapper',
      [0, -0.42],
      [0.32, 0.01],
      [0.63, -0.72],
      [0.85, -0.27],
      [1, -0.42],
    ),
    heave('eyes', [0, 5], [0.43, -6], [0.78, 0], [1, 5]),
    hinge('eyes', [0, -0.14], [0.62, -0.51], [1, -0.14]),
  ],
  near: [
    across('eyes', [0, 2], [0.41, 8, SNAP], [0.62, -4], [1, 0]),
    hinge('grip', [0, 0], [0.63, 0.22], [1, -0.31]),
    hinge('clapper', [0, 0], [0.48, -0.12], [1, 0.09]),
  ],
};

const ramMaestro: PlayerPlan = {
  id: 'rammaestro',
  facing: -1,
  contact: ['baa', -20, -10],
  cycle: { stride: 87 },
  joints: [
    ['coat', 'root', 0, 3, 6, 69, 1],
    ['baa', 'coat', 1, -12, -21, 68, 3, [144, 177]],
    ['baton', 'coat', 2, 18, 5, -62, 4, [180, 246], 0.82],
    ['knuckle', 'coat', 2, -20, 5, -45, 0, [180, 246], -1.5, FAR_LIMB],
    ['leg', 'root', 3, -11, 22, 30, 0, [135, 45]],
    ['heel', 'root', 3, 18, 22, 30, 0, [135, 45], 0, FAR_LIMB],
  ],
  run: [
    ...tread('leg', 'heel', -0.57, -4, 8, 3, 2),
    hinge('coat', [0, 0.12], [0.49, -0.22], [1, 0.12]),
    heave('coat', [0, -1], [0.27, 3], [0.51, -1], [0.8, 2], [1, -1]),
    hinge('baa', [0, -0.18], [0.28, 0.12], [0.59, 0.38], [1, -0.18]),
    heave('baa', [0, 2], [0.27, -4], [0.52, 1], [0.76, -2], [1, 2]),
    hinge(
      'baton',
      [0, 0.35, LATE_SWEEP],
      [0.28, 1.3],
      [0.56, 0.54],
      [0.75, 0.98],
      [1, 0.35],
    ),
    hinge(
      'knuckle',
      [0, -0.84],
      [0.49, 0.56, EARLY_SWEEP],
      [0.72, -0.54],
      [1, -0.84],
    ),
  ],
  near: [
    hinge('baa', [0, 0], [0.55, 0.23, HEAVE], [1, -0.22]),
    hinge('baton', [0, 0], [0.65, 0.23, EARLY_SWEEP], [1, -0.52]),
    hinge('knuckle', [0, 0], [1, -0.33]),
    across('baa', [0, 0], [0.4, 4, OVERSHOOT], [1, -8]),
  ],
};

const trapezePony: PlayerPlan = {
  id: 'trapezepony',
  facing: -1,
  contact: ['teeth', -25, 0],
  cycle: { period: 0.94 },
  joints: [
    ['trapeze', 'root', 3, 0, -77, 72, 2, [144, 49]],
    ['hold', 'trapeze', 2, -21, 45, 43, 4, [87, 225], 2.42],
    ['grasp', 'trapeze', 2, 15, 45, 42, 1, [87, 225], 2.24, FAR_LIMB],
    ['leotard', 'trapeze', 0, 3, 78, 76, 3],
    ['teeth', 'leotard', 1, -27, -6, 57, 6, [170, 192]],
    ['kick', 'leotard', 2, 2, 13, -40, 5, [222, 85], -0.63],
    ['curl', 'leotard', 2, -17, 10, 40, 1, [222, 85], -0.7, FAR_LIMB],
  ],
  run: [
    hinge('trapeze', [0, -0.22], [0.49, 0.39], [1, -0.22]),
    hinge('hold', [0, 0.12], [0.39, -0.26], [0.75, 0.29], [1, 0.12]),
    hinge('grasp', [0, -0.09], [0.55, 0.21], [1, -0.09]),
    hinge('leotard', [0, 0.29], [0.64, -0.28], [1, 0.29]),
    heave('leotard', [0, -2], [0.28, 3], [0.72, -5], [1, -2]),
    hinge('teeth', [0, -0.22], [0.39, 0.24], [0.78, -0.34], [1, -0.22]),
    hinge('kick', [0, 0.12], [0.47, -0.96], [0.81, 0.64], [1, 0.12]),
    hinge('curl', [0, -0.3], [0.41, 0.94], [0.86, -0.91], [1, -0.3]),
  ],
  near: [
    hinge('trapeze', [0, 0], [0.61, 0.04], [1, -0.07]),
    heave('trapeze', [0, 0], [0.4, -6], [1, 2]),
    hinge('teeth', [0, 0], [0.63, 0.27], [1, -0.11]),
    hinge('curl', [0, 0], [0.67, -0.22, SNAP], [1, 0.46]),
  ],
};

/** A handbell that fights the wand, a self-conducting ram and a novice trapeze act. */
export const BRAVO = { bell, ramMaestro, trapezePony };
