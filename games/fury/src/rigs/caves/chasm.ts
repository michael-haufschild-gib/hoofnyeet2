import { across, heave, hinge } from '../joints';
import { springboard } from '../players/steps';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const volcano: PlayerPlan = {
  id: 'volcano',
  facing: -1,
  contact: ['rock', -26, 9],
  cycle: { period: 0.83 },
  joints: [
    ['rock', 'root', 0, 0, 12, 99, 4],
    ['smoke', 'rock', 1, 2, -27, 64, 1, [144, 187]],
    ['lava', 'rock', 2, -4, -30, 49, 3],
    ['drip', 'lava', 3, 10, -4, 34, 2, [118, 205], 0.93],
    ['spit', 'lava', 3, -9, 0, -31, 2, [118, 205], -0.73],
  ],
  run: [
    springboard(7),
    hinge('rock', [0, 0], [0.25, -0.05], [0.64, 0.09], [0.93, 0], [1, 0]),
    heave('smoke', [0, 14], [0.17, 15, SNAP], [0.58, -5], [0.94, 13], [1, 14]),
    hinge('smoke', [0, -0.24], [0.4, 0.2], [0.67, -0.13], [1, -0.24]),
    heave(
      'lava',
      [0, 11],
      [0.18, 13, SNAP],
      [0.53, -15, HEAVE],
      [0.91, 14],
      [1, 11],
    ),
    hinge('drip', [0, 0.39], [0.35, -0.41], [0.67, 0.3], [1, 0.39]),
    hinge('spit', [0, -0.7], [0.29, 0.3], [0.75, -0.5], [1, -0.7]),
  ],
  near: [
    across('smoke', [0, 1], [0.62, 6], [1, 8]),
    across('lava', [0, 3], [0.43, 0, SNAP], [0.81, -9], [1, -6]),
    hinge('lava', [0, 0], [0.61, 0.21, OVERSHOOT], [1, -0.33]),
  ],
};

const propeller: PlayerPlan = {
  id: 'propeller',
  facing: -1,
  contact: ['dizzy', -22, 3],
  cycle: { period: 0.6 },
  joints: [
    ['dizzy', 'root', 1, 0, -11, 76, 2],
    ['left', 'dizzy', 2, -22, 6, 57, 1, [213, 135], -0.1],
    ['right', 'dizzy', 2, 20, 5, -58, 1, [213, 135], 0.13],
    ['drill', 'dizzy', 0, -9, 17, 49, 1, [143, 52], 0.38],
    ['blood', 'drill', 3, 0, 31, 19, 4, [147, 67]],
  ],
  run: [
    springboard(8),
    hinge('dizzy', [0, 0.11], [0.46, -0.09], [0.8, 0.13], [1, 0.11]),
    hinge('left', [0, 0.57], [0.32, -0.44], [0.69, 0.74], [1, 0.57]),
    hinge('right', [0, -0.27], [0.41, 0.59], [0.81, -0.66], [1, -0.27]),
    hinge(
      'drill',
      [0, -0.39],
      [0.22, 0.45],
      [0.54, -0.51],
      [0.76, 0.44],
      [1, -0.39],
    ),
    hinge('blood', [0, 0.34], [0.42, -0.47], [0.76, 0.31], [1, 0.34]),
  ],
  near: [
    hinge('drill', [0, 0], [0.52, -0.37, HEAVE], [0.83, 0.39], [1, 0.32]),
    hinge('dizzy', [0, -0.1], [0.43, 0.21], [1, -0.09]),
    heave('blood', [0, -1], [0.58, 0], [1, 3]),
  ],
};

const eggling: PlayerPlan = {
  id: 'eggling',
  facing: -1,
  contact: ['shell', -26, 6],
  cycle: { stride: 114 },
  joints: [
    ['shell', 'root', 0, 0, 16, 91, 3],
    ['rex', 'shell', 1, -7, -21, 61, 2, [161, 204]],
    ['cap', 'rex', 2, 6, -30, 49, 4, [156, 218]],
    ['curl', 'shell', 3, -24, -14, 28, 5, [188, 61]],
    ['claw', 'shell', 3, 14, -15, -29, 5, [188, 61]],
  ],
  run: [
    springboard(12),
    hinge('shell', [0, -0.01], [0.32, 0.13], [0.73, -0.1], [1, -0.01]),
    heave('rex', [0, 5], [0.46, -7], [0.61, -8, HEAVE], [0.94, 6], [1, 5]),
    hinge('rex', [0, -0.13], [0.48, 0.16], [0.83, -0.17], [1, -0.13]),
    hinge('cap', [0, -0.23], [0.34, -0.39], [0.73, 0.13], [1, -0.23]),
    heave('curl', [0, 0], [0.32, -6], [0.84, 2], [1, 0]),
    heave('claw', [0, 1], [0.56, -5], [0.91, 2], [1, 1]),
  ],
  near: [
    across('rex', [0, 1], [0.55, -2], [1, -6]),
    hinge('curl', [0, 0], [0.58, 0.33], [1, -0.24]),
    hinge('cap', [0, 0], [0.62, 0.38, SNAP], [1, -0.29]),
  ],
};

/** A second temper in the lava, a rotary nosebleed and the world's first crash helmet. */
export const CHASM = { volcano, propeller, eggling };
