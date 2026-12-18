import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { FAR_LIMB, tread } from '../players/steps';

const aceEgg: PlayerPlan = {
  id: 'aceegg',
  facing: 1,
  cycle: { stride: 126 },
  contact: ['shell', 27, -1],
  joints: [
    ['shell', 'root', 0, -2, 19, 81, 3],
    ['pilot', 'shell', 1, 10, -39, 72, 1],
    ['hat', 'shell', 2, -26, -24, 60, 0, [63, 197], -0.25],
    ['scarf', 'pilot', 3, -22, 3, 70, -1, [232, 143]],
  ],
  run: [
    hinge(
      'shell',
      [0, 0.17],
      [0.21, 0.04],
      [0.46, -0.22],
      [0.86, 0.18],
      [1, 0.17],
    ),
    heave('shell', [0, -2], [0.15, 0], [0.46, 0], [0.66, 0], [1, -2]),
    hinge('pilot', [0, -0.16], [0.43, 0.28], [1, -0.16]),
    heave('pilot', [0, 0], [0.21, 4], [0.48, -6], [0.71, 2], [1, 0]),
    hinge('hat', [0, -0.59], [0.34, -0.13], [0.67, -0.74], [1, -0.59]),
    hinge(
      'scarf',
      [0, 0.14],
      [0.24, -0.33],
      [0.52, 0.29],
      [0.76, -0.14],
      [1, 0.14],
    ),
  ],
  near: [
    hinge('hat', [0, 0], [0.3, -0.19, OVERSHOOT], [0.61, -0.82], [1, -0.55]),
    hinge('pilot', [0, 0], [0.38, -0.13], [0.7, 0.26], [1, 0.11]),
    heave('pilot', [0, 0], [0.37, 6, SNAP], [0.64, -6], [1, 4]),
  ],
};

const roastRunner: PlayerPlan = {
  id: 'roastrunner',
  facing: -1,
  cycle: { stride: 102 },
  contact: ['roast', -24, 13],
  joints: [
    ['roast', 'root', 0, 7, -8, 66, 2],
    ['wattle', 'roast', 1, -18, 1, 56, 3, [198, 234]],
    ['wing', 'roast', 3, 3, -4, 46, 4, [54, 167], 0.38],
    ['right', 'root', 2, 9, 11, 47, 1, [177, 58]],
    ['left', 'root', 2, -8, 11, 47, 0, [177, 58], 0, FAR_LIMB],
  ],
  run: [
    ...tread('right', 'left', -0.61, -4, 12, 5, -4),
    heave('roast', [0, -4], [0.14, 2], [0.43, -3], [0.63, 2], [1, -4]),
    hinge('roast', [0, 0.08], [0.46, -0.13], [1, 0.08]),
    hinge(
      'wing',
      [0, 0.21],
      [0.13, -0.57],
      [0.42, 0.13],
      [0.65, -0.71],
      [1, 0.21],
    ),
    hinge(
      'wattle',
      [0, -0.07],
      [0.27, 0.22],
      [0.51, -0.12],
      [0.8, 0.12],
      [1, -0.07],
    ),
  ],
  near: [
    hinge('wing', [0, 0], [0.32, 0.38], [0.73, -0.6], [1, -0.12]),
    hinge('wattle', [0, 0], [0.36, 0.17, HEAVE], [0.74, -0.24], [1, -0.17]),
    across('wattle', [0, 2], [0.46, 0], [1, -4]),
  ],
};

const gasPig: PlayerPlan = {
  id: 'gaspig',
  facing: -1,
  cycle: { period: 0.57 },
  contact: ['belly', -28, 16],
  joints: [
    ['belly', 'root', 0, 7, -4, 86, 2],
    ['grin', 'belly', 1, -28, -9, 66, 3, [154, 168]],
    ['wing', 'belly', 2, 0, -12, 58, 4, [44, 235]],
    ['jet', 'belly', 3, 19, 3, 58, 1, [28, 139]],
    ['puff', 'belly', [null, 3], 25, 5, 43, 0, [67, 143]],
  ],
  run: [
    heave('belly', [0, 4, HEAVE], [0.27, 10, SNAP], [0.62, -18], [1, 4]),
    hinge('belly', [0, 0.06], [0.24, -0.14], [0.56, 0.17], [1, 0.06]),
    hinge('grin', [0, -0.19], [0.28, -0.06], [0.6, 0.19], [1, -0.19]),
    hinge(
      'wing',
      [0, -0.16],
      [0.26, 0.99],
      [0.48, -0.34],
      [0.7, 0.72],
      [1, -0.16],
    ),
    hinge(
      'jet',
      [0, 0.24],
      [0.27, 0.55, SNAP],
      [0.46, 0.02],
      [0.75, 0.43],
      [1, 0.24],
    ),
    reveal('puff', [0, null], [0.28, 3], [0.9, null]),
    across('puff', [0, 0], [0.28, 0, 'linear'], [0.9, 54], [1, 0]),
    heave('puff', [0, 0], [0.28, 0], [0.6, 18], [0.9, 5], [1, 0]),
    hinge('puff', [0, 0], [0.28, 0], [0.9, -0.96], [1, 0]),
  ],
  near: [
    hinge('grin', [0, 0], [0.61, -0.23], [1, 0.07]),
    heave('belly', [0, -8], [0.45, -13], [1, 6]),
    across('jet', [0, -4], [0.51, 0], [1, 6]),
  ],
};

/** Three holidaymakers under their own steam. */
export const COACH = { aceEgg, roastRunner, gasPig };
