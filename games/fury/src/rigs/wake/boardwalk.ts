import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const rigor: PlayerPlan = {
  id: 'rigor',
  facing: -1,
  cycle: { stride: 148 },
  contact: ['bridle', -35, -7],
  crown: ['bridle', -6, -46],
  joints: [
    ['pole', 'root', 3, 11, 44.5, 108, 1, [144, 273]],
    ['saddle', 'pole', 0, 4, -36, 91, 2],
    ['bridle', 'saddle', 1, -22, -13, 68, 4, [198, 209]],
    ['hoof', 'saddle', 2, -24, 9, 36, 3, [150, 91]],
    ['frog', 'saddle', 2, -26, -4, 36, 0, [217, 116], 0, FAR_LIMB],
  ],
  run: [
    springboard(7),
    hinge('pole', [0, 0.01], [0.35, -0.1], [0.74, 0.11], [1, 0.01]),
    heave('saddle', [0, -1], [0.17, 4], [0.56, -7, HEAVE], [0.93, 3], [1, -1]),
    hinge('saddle', [0, -0.06], [0.23, 0.13], [0.63, -0.12], [1, -0.06]),
    hinge('bridle', [0, -0.16], [0.34, 0.18], [0.72, -0.08], [1, -0.16]),
    hinge('hoof', [0, -0.32], [0.37, 0.26], [0.56, 0.09], [1, -0.32]),
    hinge('frog', [0, 0.28], [0.36, -0.38], [0.8, 0.49], [1, 0.28]),
  ],
  near: [
    hinge('bridle', [0, 0], [0.34, 0.2], [0.68, -0.19], [1, 0.13]),
    hinge('hoof', [0, 0], [0.44, -0.16, OVERSHOOT], [0.8, 0.32], [1, 0.18]),
    heave('saddle', [0, 0], [0.39, 1], [0.72, -5], [1, 1]),
  ],
};

const rigger: PlayerPlan = {
  id: 'rigger',
  facing: -1,
  cycle: { period: 0.54 },
  contact: ['monitor', -24, 5],
  crown: ['bill', 2, -44],
  joints: [
    ['monitor', 'root', 0, 7, 1, 78, 1],
    ['bill', 'monitor', 1, -8, -23, 61, 3, [196, 223]],
    ['paddles', 'bill', 3, -23, -9, 39, 4, [214, 85]],
    ['wing', 'monitor', 2, 11, -12, 55, 2, [42, 183]],
    ['pinion', 'monitor', 2, 9, -19, 50, 0, [42, 183], 0, FAR_LIMB],
  ],
  run: [
    heave('monitor', [0, 6], [0.26, 9], [0.6, -7], [1, 6]),
    hinge('monitor', [0, -0.06], [0.37, 0.13], [0.72, -0.11], [1, -0.06]),
    hinge('bill', [0, 0.05], [0.37, -0.16], [0.68, 0.19], [1, 0.05]),
    hinge('paddles', [0, -0.32], [0.27, -0.74], [0.58, 0.18], [1, -0.32]),
    hinge('wing', [0, 0.08], [0.24, -0.69], [0.58, 1.1], [1, 0.08]),
    hinge('pinion', [0, -0.79], [0.31, -1.13], [0.68, 0.31], [1, -0.79]),
  ],
  near: [
    heave('monitor', [0, -7], [0.45, -12], [1, 0]),
    hinge('bill', [0, 0], [0.37, 0.23], [0.73, -0.27], [1, -0.13]),
    hinge('paddles', [0, 0], [0.46, -0.44, SNAP], [0.76, 0.43], [1, 0.12]),
    across('bill', [0, 0], [0.33, 3], [0.74, -3], [1, -1]),
  ],
};

const lastRide: PlayerPlan = {
  id: 'lastride',
  facing: -1,
  cycle: { stride: 142 },
  contact: ['bumper', -39, 5],
  crown: ['skull', -4, -33],
  joints: [
    ['bumper', 'root', 0, -4, 15, 112, 3],
    ['skull', 'bumper', 1, 17, -42, 65, 1],
    ['wheel', 'bumper', 2, -16, -19, 37, 2],
    ['aerial', 'bumper', 3, 34, -3, 65, 0, [84, 247]],
  ],
  run: [
    hinge('bumper', [0, 0.03], [0.38, -0.06], [0.76, 0.06], [1, 0.03]),
    hinge(
      'wheel',
      [0, 0.45],
      [0.33, -0.56],
      [0.63, 0.17],
      [0.82, -0.11],
      [1, 0.45],
    ),
    hinge('skull', [0, 0.09], [0.41, -0.14], [0.78, 0.19], [1, 0.09]),
    heave('skull', [0, -3], [0.17, 3], [0.51, -2], [0.76, 2], [1, -3]),
    hinge('aerial', [0, -0.19], [0.29, 0.28], [0.62, -0.26], [1, -0.19]),
  ],
  near: [
    hinge('wheel', [0, 0], [0.32, 0.44], [0.66, -0.87], [1, 0.32]),
    across('skull', [0, 0], [0.34, 5], [0.71, -4], [1, -3]),
    hinge('skull', [0, 0], [0.41, 0.27], [0.72, -0.25], [1, -0.14]),
    hinge('aerial', [0, 0], [0.48, -0.16], [0.83, 0.42], [1, 0.07]),
  ],
};

/** A runaway carousel mount, a gull on emergency duty and a joyrider steering from the grave. */
export const BOARDWALK = { rigor, rigger, lastRide };
