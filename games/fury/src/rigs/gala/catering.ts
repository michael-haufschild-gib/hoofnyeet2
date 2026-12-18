import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const tuxTomato: PlayerPlan = {
  id: 'tuxtomato',
  facing: -1,
  contact: ['fruit', -19, -10],
  cycle: { stride: 93 },
  joints: [
    ['tux', 'root', 0, 2, 8, 99, 1],
    ['fruit', 'tux', [2, 1], -6, -13, 72, 2, [135, 206]],
    ['shoe', 'root', 3, -11, 18, -35, 0, [128, 45]],
    ['boot', 'root', 3, 15, 18, -35, 0, [128, 45], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.63, -5, 11, 4, 0),
    heave('tux', [0, -2], [0.25, 3], [0.54, -4], [0.75, 4], [1, -2]),
    hinge('tux', [0, 0.15], [0.47, -0.18], [1, 0.15]),
    hinge('fruit', [0, -0.18], [0.46, 0.24], [0.71, -0.28], [1, -0.18]),
    heave('fruit', [0, 4], [0.27, -5], [0.64, 2], [1, 4]),
  ],
  near: [
    reveal('fruit', [0, 2], [0.48, 1]),
    across('fruit', [0, 2], [0.41, 8, SNAP], [0.61, -9], [1, -4]),
    hinge('tux', [0, 0], [0.38, 0.18], [0.62, -0.21], [1, -0.1]),
    hinge('fruit', [0, 0], [0.43, -0.29], [0.58, 0.39], [1, 0.14]),
  ],
};

const octoWaiter: PlayerPlan = {
  id: 'octowaiter',
  facing: -1,
  contact: ['dinner', -15, -1],
  cycle: { stride: 129 },
  joints: [
    ['cart', 'root', 0, 0, 30, 103, 3],
    ['chef', 'cart', 1, 7, -41, 79, 2],
    ['reach', 'chef', 2, -21, 17, 62, 4, [227, 179], 0.16],
    ['dinner', 'reach', 3, -34, -4, 49, 5, [141, 206]],
    ['balance', 'chef', 2, 19, 13, -51, 1, [229, 180], -0.23],
    ['tip', 'chef', 2, 7, 21, -32, 4, [93, 156], 0.6],
  ],
  run: [
    hinge('chef', [0, 0.13], [0.54, -0.18], [1, 0.13]),
    heave('chef', [0, 0], [0.29, -4], [0.65, 4], [1, 0]),
    hinge('reach', [0, 0.16], [0.35, -0.47], [0.86, 0.41], [1, 0.16]),
    hinge('dinner', [0, -0.16], [0.4, 0.34], [0.83, -0.34], [1, -0.16]),
    hinge('balance', [0, -0.17], [0.42, 0.57], [0.81, -0.38], [1, -0.17]),
    hinge('tip', [0, 0.17], [0.34, -0.51], [0.66, 0.63], [1, 0.17]),
  ],
  near: [
    across('chef', [0, 0], [0.52, -8, OVERSHOOT], [1, 8]),
    hinge('reach', [0, 0], [0.37, -0.33], [0.78, 0.34], [1, 0.21]),
    hinge('dinner', [0, 0], [0.31, 0.51, HEAVE], [0.73, -0.53], [1, 0.1]),
    heave('dinner', [0, 0], [0.41, 3], [0.8, -5], [1, 2]),
  ],
};

const lodgerTurkey: PlayerPlan = {
  id: 'lodgerturkey',
  facing: -1,
  contact: ['roast', -39, 6],
  cycle: { stride: 117 },
  joints: [
    ['roast', 'root', 0, -2, 18, 96, 1],
    ['drumstick', 'roast', 1, 12, -2, 62, 0, [103, 208], 0.28],
    ['tenant', 'roast', 2, -14, 0, 61, 3, [139, 231]],
    ['pea', 'roast', 3, 9, 15, 57, 2, [57, 218]],
  ],
  run: [
    springboard(14),
    hinge('roast', [0, 0.14], [0.36, -0.15], [0.65, 0.27], [1, 0.14]),
    hinge('drumstick', [0, 0.55], [0.33, -0.21], [0.71, 0.43], [1, 0.55]),
    heave('tenant', [0, 6], [0.29, 9, SNAP], [0.54, -12], [0.79, -9], [1, 6]),
    hinge('tenant', [0, -0.05], [0.42, 0.29], [0.76, -0.32], [1, -0.05]),
    hinge('pea', [0, -0.19], [0.4, 0.55], [0.71, -0.29], [1, -0.19]),
  ],
  near: [
    hinge('tenant', [0, 0], [0.44, 0.26], [1, -0.26]),
    hinge('pea', [0, 0], [0.62, 0.18, HEAVE], [1, -0.51]),
    heave('tenant', [0, 5], [0.62, -4], [1, -3]),
  ],
};

/** Black tie, six arms short of a full staff and a turkey with a live tenant. */
export const CATERING = { tuxTomato, octoWaiter, lodgerTurkey };
