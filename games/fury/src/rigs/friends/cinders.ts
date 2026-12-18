import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const meltedTaper: PlayerPlan = {
  id: 'meltedtaper',
  facing: -1,
  cycle: { period: 0.61 },
  contact: ['wick', -17, 14],
  joints: [
    ['pool', 'root', 0, 0, 13, 93, 3],
    ['wick', 'root', 1, -9, -7, 90, 4],
    ['skull', 'pool', [2, 3], 16, -2, 61, 2, [136, 168]],
  ],
  run: [
    springboard(8),
    across('pool', [0, -2], [0.34, 6], [0.78, -5], [1, -2]),
    hinge('pool', [0, -0.08], [0.54, 0.09], [1, -0.08]),
    hinge('wick', [0, 0.13], [0.46, -0.21], [0.83, 0.19], [1, 0.13]),
    heave('wick', [0, 6], [0.31, -2], [0.55, -7], [0.83, 7], [1, 6]),
    hinge('skull', [0, -0.23], [0.39, 0.19], [0.73, -0.27], [1, -0.23]),
    heave('skull', [0, 9], [0.26, -8], [0.54, -10, HEAVE], [0.91, 8], [1, 9]),
  ],
  near: [
    reveal('skull', [0, 2], [0.38, 3]),
    heave('skull', [0, 3], [0.39, 8, OVERSHOOT], [0.68, -8], [1, -6]),
    across('skull', [0, 0], [0.27, -6], [0.63, 5], [1, 4]),
    across('wick', [0, 2], [0.39, 8, SNAP], [0.63, -6], [1, -4]),
    hinge('wick', [0, 0], [0.42, -0.07], [0.72, 0.16], [1, 0.07]),
  ],
};

const lastKetchup: PlayerPlan = {
  id: 'lastketchup',
  facing: -1,
  cycle: { stride: 133 },
  contact: ['grin', -18, 14],
  joints: [
    ['squeeze', 'root', 0, -5, -11, 79, 2],
    ['grin', 'squeeze', 1, -4, 4, 58, 4],
    ['squirt', 'squeeze', 2, 0, -30, 54, 3, [48, 202], 0.46],
    ['skate', 'root', 3, -10, 14.5, 43, 1, [154, 62]],
    ['push', 'root', 3, 10, 14.5, 43, 0, [154, 62], 0, FAR_LIMB],
  ],
  run: [
    across('skate', [0, -5], [0.48, 4], [1, -5]),
    across('push', [0, 4], [0.59, -4], [1, 4]),
    hinge('push', [0, 0], [0.33, -0.67], [0.54, -0.31], [0.71, 0], [1, 0]),
    heave('push', [0, 0], [0.34, -12], [0.62, -3], [0.75, 0], [1, 0]),
    hinge('squeeze', [0, -0.08], [0.47, 0.21], [1, -0.08]),
    heave('squeeze', [0, 2], [0.47, -3], [1, 2]),
    hinge('grin', [0, 0.18], [0.5, -0.16], [1, 0.18]),
    hinge(
      'squirt',
      [0, -0.19],
      [0.21, 0.06],
      [0.49, -0.31],
      [0.77, 0.21],
      [1, -0.19],
    ),
  ],
  near: [
    across('grin', [0, 0], [0.37, 6], [0.66, -4], [1, -2]),
    hinge(
      'squirt',
      [0, 0],
      [0.29, 0.14, HEAVE],
      [0.54, -0.62],
      [0.76, 0.22],
      [1, 0.13],
    ),
    hinge('squeeze', [0, 0], [0.33, -0.24], [0.67, 0.12], [1, 0.06]),
    heave('grin', [0, 0], [0.41, -5, SNAP], [0.67, 5], [1, 3]),
  ],
};

const lastMustard: PlayerPlan = {
  id: 'lastmustard',
  facing: -1,
  cycle: { stride: 128 },
  contact: ['face', -14, 11],
  joints: [
    ['bottle', 'root', 0, -6, -12, 84, 2],
    ['face', 'bottle', 1, -4, 6, 59, 4],
    ['punch', 'bottle', 2, 7, 12, 52, 3, [238, 128], -0.28],
    ['brake', 'root', 3, -11, 18.5, 43, 1, [151, 80]],
    ['wheel', 'root', 3, 8, 18.5, 43, 0, [151, 80], 0, FAR_LIMB],
  ],
  run: [
    across('brake', [0, -5], [0.51, 5], [1, -5]),
    across('wheel', [0, 1], [0.41, -5], [0.79, 4], [1, 1]),
    hinge('brake', [0, 0], [0.37, 0], [0.61, 0.39], [0.9, 0], [1, 0]),
    heave('brake', [0, 0], [0.29, 0], [0.62, -9], [0.92, 0], [1, 0]),
    hinge('bottle', [0, 0.12], [0.47, -0.19], [1, 0.12]),
    heave('bottle', [0, -2], [0.31, 2], [0.68, -3], [1, -2]),
    hinge('face', [0, -0.09], [0.41, 0.13], [0.81, -0.16], [1, -0.09]),
    hinge('punch', [0, -0.14], [0.43, 0.38], [0.76, -0.31], [1, -0.14]),
  ],
  near: [
    hinge(
      'punch',
      [0, 0],
      [0.37, -0.41, SNAP],
      [0.53, 0.71],
      [0.76, -0.21],
      [1, 0.49],
    ),
    across('punch', [0, 0], [0.33, 6, HEAVE], [0.53, -8], [0.75, 3], [1, -8]),
    across('face', [0, 0], [0.49, 7], [1, -4]),
    hinge('bottle', [0, 0], [0.53, 0.21], [1, -0.12]),
  ],
};

/** A skull surfaces in the wax while two skaters race to get the last squirt in. */
export const CINDERS = { meltedTaper, lastKetchup, lastMustard };
