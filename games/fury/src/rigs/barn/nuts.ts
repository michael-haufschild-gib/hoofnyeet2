import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { FAR_LIMB, tread } from '../players/steps';

const buck: PlayerPlan = {
  id: 'buck',
  facing: 1,
  cycle: { stride: 115 },
  contact: ['hankie', 22, 6],
  joints: [
    ['hankie', 'root', 0, 0, 11, 60, 1],
    ['teeth', 'hankie', 1, 10, -15, 68, 3, [131, 214]],
    ['tail', 'hankie', 3, -18, 7, 74, 0, [174, 247], -0.12],
    ['paw', 'hankie', 2, -11, 5, 39, 2, [92, 48]],
    ['foot', 'hankie', 2, 9, 4, 40, -1, [92, 48], 0, FAR_LIMB],
  ],
  run: [
    heave(
      'hankie',
      [0, 0],
      [0.12, 1, SNAP],
      [0.57, -28, HEAVE],
      [0.93, 1],
      [1, 0],
    ),
    hinge('hankie', [0, 0], [0.23, -0.14], [0.5, -0.04], [0.81, 0.12], [1, 0]),
    hinge(
      'tail',
      [0, 0.01],
      [0.2, 0.38],
      [0.51, -0.47],
      [0.75, -0.22],
      [1, 0.01],
    ),
    hinge(
      'teeth',
      [0, 0.15],
      [0.12, 0.23, SNAP],
      [0.46, -0.13],
      [0.82, 0.06],
      [1, 0.15],
    ),
    hinge('paw', [0, 0], [0.14, 0.15], [0.32, 0.62], [0.67, -0.78], [1, 0]),
    hinge('foot', [0, 0], [0.11, 0.28], [0.44, -0.86], [0.79, 0.24], [1, 0]),
  ],
  near: [
    across('teeth', [0, -2], [0.5, 0], [1, 7]),
    hinge('teeth', [0, 0], [0.36, -0.14, OVERSHOOT], [0.64, 0.2], [1, 0.09]),
    hinge('tail', [0, -0.04], [0.72, -0.31], [1, 0.15]),
  ],
};

const wiener: PlayerPlan = {
  id: 'wiener',
  facing: 1,
  cycle: { stride: 75 },
  contact: ['snarl', 23, 9],
  joints: [
    ['belt', 'root', 0, -7, 2, 83, 1],
    ['snarl', 'belt', 1, 30, -4, 75, 3, [122, 154]],
    ['rocket', 'belt', 3, -5, -14, 75, 2, [141, 190], 0.1],
    ['front', 'root', 2, 15, 11, 43, 0, [140, 36]],
    ['right', 'root', 2, 20, 11, 43, -1, [140, 36], 0, FAR_LIMB],
    ['back', 'root', 2, -29, 11, 43, 0, [140, 36]],
    ['left', 'root', 2, -23, 11, 43, -1, [140, 36], 0, FAR_LIMB],
  ],
  run: [
    ...tread('front', 'right', 0.43, 4, 11, 3, 1),
    ...tread('left', 'back', 0.43, 4, 9, 3, 1),
    heave('belt', [0, -3], [0.13, 1], [0.46, -2], [0.68, 2], [1, -3]),
    hinge('rocket', [0, -0.09], [0.32, 0.06], [0.78, -0.14], [1, -0.09]),
    hinge('snarl', [0, 0.04], [0.31, -0.13], [0.65, 0.14], [1, 0.04]),
  ],
  near: [
    heave(
      'root',
      [0, 0],
      [0.2, 0, SNAP],
      [0.47, -24],
      [0.73, -27, HEAVE],
      [1, 0],
    ),
    hinge(
      'root',
      [0, 0],
      [0.28, 0, OVERSHOOT],
      [0.45, 0.21],
      [0.81, -0.19],
      [1, 0],
    ),
    hinge(
      'rocket',
      [0, 0],
      [0.19, -0.08],
      [0.33, 0.32],
      [0.78, -0.17],
      [1, 0.05],
    ),
    hinge('left', [0, 0], [0.3, 0], [0.64, 0.74], [0.86, 0.64], [1, 0]),
    hinge('back', [0, 0], [0.23, 0], [0.47, 0.61], [0.78, 0.93], [1, 0]),
    across('snarl', [0, -1], [0.42, 6], [1, 2]),
  ],
};

const panicWool: PlayerPlan = {
  id: 'panicwool',
  facing: 1,
  cycle: { period: 0.37 },
  contact: ['wool', 34, 13],
  joints: [
    ['wool', 'root', 0, -3, 0, 91, 1],
    ['cry', 'wool', [1, 3], 6, -11, 81, 3],
    ['left', 'wool', 2, -24, 14, 42, 2, [81, 47]],
    ['right', 'wool', 2, 20, 14, -42, 2, [81, 47]],
    ['heel', 'wool', 2, -12, 17, 38, 0, [81, 47], 0, FAR_LIMB],
    ['toe', 'wool', 2, 10, 17, -38, 0, [81, 47], 0, FAR_LIMB],
  ],
  run: [
    heave('wool', [0, 0], [0.27, -16], [0.49, 0], [0.73, -11], [1, 0]),
    hinge(
      'wool',
      [0, -0.07],
      [0.29, 0.09],
      [0.5, 0.02],
      [0.84, -0.1],
      [1, -0.07],
    ),
    hinge(
      'left',
      [0, 0.07],
      [0.28, 0.91],
      [0.57, -0.17],
      [0.76, -0.42],
      [1, 0.07],
    ),
    hinge(
      'right',
      [0, -0.06],
      [0.25, 0.47],
      [0.54, 0.02],
      [0.71, -0.83],
      [1, -0.06],
    ),
    hinge(
      'heel',
      [0, 0.08],
      [0.24, -0.46],
      [0.53, 0.12],
      [0.74, 0.79],
      [1, 0.08],
    ),
    hinge(
      'toe',
      [0, -0.13],
      [0.27, -0.79],
      [0.49, -0.06],
      [0.75, 0.51],
      [1, -0.13],
    ),
    hinge('cry', [0, -0.12], [0.41, 0.2], [1, -0.12]),
  ],
  near: [
    reveal('cry', [0, 1], [0.34, 3], [0.58, 1], [0.73, 3]),
    heave(
      'cry',
      [0, 2],
      [0.33, 0, SNAP],
      [0.54, -5],
      [0.65, 1, SNAP],
      [0.8, -5],
      [1, -2],
    ),
    across('cry', [0, -3], [0.31, 8], [0.58, 4], [1, 8]),
  ],
};

/** A squirrel clearing a hurdle, a sausage going supersonic and four legs fighting gravity. */
export const NUTS = { buck, wiener, panicWool };
