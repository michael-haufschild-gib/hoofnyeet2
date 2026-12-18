import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { springboard } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const velvetHat: PlayerPlan = {
  id: 'velvethat',
  facing: -1,
  cycle: { period: 0.42 },
  contact: ['crown', -34, 2],
  crown: ['crown', 0, -65],
  joints: [
    ['brim', 'root', 1, 0, 27, 97, 1],
    ['crown', 'brim', 0, 0, -6, 92, 2, [146, 219]],
    ['scowl', 'brim', 2, -4, -5, 59, 4],
    ['tooth', 'brim', 3, -4, 2, 23, 3, [146, 42]],
  ],
  run: [
    springboard(5),
    hinge('brim', [0, -0.04], [0.39, 0.17], [0.72, -0.15], [1, -0.04]),
    hinge('crown', [0, -0.12], [0.41, 0.22], [0.77, -0.24], [1, -0.12]),
    heave('crown', [0, 4], [0.28, -3], [0.68, -8], [1, 4]),
    heave('scowl', [0, 1], [0.39, -6], [0.61, -4], [1, 1]),
    hinge('tooth', [0, 0.11], [0.31, -0.27], [0.7, 0.41], [1, 0.11]),
  ],
  near: [
    across('scowl', [0, -1], [0.47, 8, SNAP], [1, -6]),
    hinge('crown', [0, 0], [0.45, 0.13], [1, -0.08]),
    heave('tooth', [0, 0], [0.62, -1], [1, 0]),
  ],
};

const duckRing: PlayerPlan = {
  id: 'duckring',
  facing: -1,
  cycle: { period: 0.53 },
  contact: ['duck', -14, -25],
  joints: [
    ['float', 'root', 0, 0, 12, 105, 2],
    ['duck', 'float', 1, -23, 1, 61, 3, [155, 238]],
    ['wing', 'float', 2, 6, 10, 40, 4, [48, 178]],
    ['drop', 'duck', 3, -11, -13, 16, 5, [146, 42]],
  ],
  run: [
    hinge('float', [0, -0.04], [0.41, 0.16], [0.82, -0.17], [1, -0.04]),
    heave('float', [0, -1], [0.5, -6], [1, -1]),
    hinge('duck', [0, -0.13], [0.4, 0.32], [0.7, -0.15], [1, -0.13]),
    hinge(
      'wing',
      [0, 0.19],
      [0.23, -0.64],
      [0.45, 0.42],
      [0.78, -0.53],
      [1, 0.19],
    ),
    hinge('drop', [0, 0.31], [0.5, -0.75], [1, 0.31]),
  ],
  near: [
    heave('duck', [0, 1], [0.54, -3, HEAVE], [1, 3]),
    hinge('wing', [0, 0], [0.57, 0.36], [1, -0.14]),
    across('drop', [0, 0], [0.52, 1], [1, -3]),
  ],
};

const looseBell: PlayerPlan = {
  id: 'loosebell',
  facing: -1,
  cycle: { period: 0.37 },
  contact: ['left', 13, 15],
  crown: ['arch', 0, -22],
  joints: [
    ['arch', 'root', 2, 0, -20, 76, 1],
    ['left', 'arch', 0, -16, 7, -56, 2, [163, 59], 0.44],
    ['right', 'arch', 0, 16, 7, 56, 2, [163, 59], -0.44],
    ['clapper', 'arch', 1, 0, 30, 45, 3, [154, 58]],
    ['eyes', 'arch', 3, -1, 20, 64, 4],
  ],
  run: [
    springboard(6),
    hinge('arch', [0, -0.08], [0.39, 0.12], [0.79, -0.14], [1, -0.08]),
    hinge('left', [0, -0.18], [0.39, 0.33], [0.7, -0.27], [1, -0.18]),
    hinge('right', [0, 0.24], [0.47, -0.36], [0.76, 0.31], [1, 0.24]),
    hinge(
      'clapper',
      [0, -0.13],
      [0.23, 0.66],
      [0.43, -0.42],
      [0.69, 0.59],
      [1, -0.13],
    ),
    heave('eyes', [0, 2], [0.29, -6], [0.53, 3], [1, 2]),
  ],
  near: [
    across('eyes', [0, 3], [0.5, 8, OVERSHOOT], [1, -4]),
    hinge('clapper', [0, 0], [0.51, -0.27], [1, 0.12]),
    hinge('left', [0, 0], [0.78, 0.11], [1, -0.13]),
  ],
};

/** A tooth peeks from the brim, a duck shakes off a drop and two bells squint at the hammer. */
export const LOST = { velvetHat, duckRing, looseBell };
