import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { COIL_SEAT, coilStride } from './coil';

const springChicken: PlayerPlan = {
  id: 'springchicken',
  facing: -1,
  cycle: { stride: 126 },
  contact: ['beak', -14, -16],
  muzzle: ['beak', 10, -56],
  joints: [
    ...COIL_SEAT,
    ['rump', 'seat', 1, 4, -23, 66, 2],
    ['beak', 'rump', 2, -13, -10, 55, 3, [158, 215]],
    ['key', 'rump', 3, 19, 6, 45, 1, [75, 236]],
  ],
  run: [
    ...coilStride(10, 16, -0.15),
    hinge('rump', [0, 0.13], [0.35, -0.16], [0.71, 0.21], [1, 0.13]),
    heave('beak', [0, 4], [0.29, 6, SNAP], [0.61, -6], [1, 4]),
    hinge('beak', [0, -0.18], [0.46, 0.07], [0.7, -0.29], [1, -0.18]),
    hinge(
      'key',
      [0, 1.13],
      [0.24, 0.32],
      [0.43, 1.47],
      [0.64, 0.16],
      [1, 1.13],
    ),
  ],
  near: [
    across('beak', [0, 0], [0.53, 7, HEAVE], [0.83, -8], [1, -6]),
    hinge('beak', [0, 0], [0.43, 0.18], [1, -0.12]),
    hinge('key', [0, 0], [0.47, -0.42], [1, 0.58]),
  ],
};

const poultrygeist: PlayerPlan = {
  id: 'poultrygeist',
  facing: -1,
  cycle: { stride: 139 },
  contact: ['head', -12, 0],
  muzzle: ['head', 6, -43],
  joints: [
    ...COIL_SEAT,
    ['shell', 'seat', 1, 3, -20, 76, 2],
    ['head', 'shell', 2, -9, -7, 54, 3, [160, 216]],
    ['ring', 'seat', 3, 0, 3, 51, 4, [144, 144], -0.31],
  ],
  run: [
    ...coilStride(13, 13, 0.19),
    hinge('ring', [0, 0.11], [0.29, -0.25], [0.73, 0.29], [1, 0.11]),
    heave('ring', [0, 3], [0.34, 4], [0.61, -3], [1, 3]),
    hinge('shell', [0, 0.26], [0.54, -0.24], [1, 0.26]),
    hinge('head', [0, -0.16], [0.32, 0.31], [0.8, -0.27], [1, -0.16]),
    heave('head', [0, 2], [0.41, -7], [0.69, 3], [1, 2]),
  ],
  near: [
    across('head', [0, 0], [0.36, -4], [0.71, 4, OVERSHOOT], [1, -5]),
    hinge('ring', [0, 0], [0.7, 0.1], [1, -0.14]),
    hinge('head', [0, 0], [0.58, -0.21], [1, 0.06]),
  ],
};

const midwife: PlayerPlan = {
  id: 'midwife',
  facing: -1,
  cycle: { stride: 132 },
  contact: ['pig', -22, -9],
  muzzle: ['pig', 5, -54],
  joints: [
    ...COIL_SEAT,
    ['pig', 'seat', 1, -3, -26, 65, 4],
    ['curls', 'pig', 2, 8, -6, 72, 3],
    ['fork', 'pig', 3, -15, 10, 49, 2, [229, 220], -0.43],
    ['pitch', 'pig', 3, 20, 12, -47, 2, [229, 220], 0.45, FAR_LIMB],
  ],
  run: [
    ...coilStride(9, 13, 0.13),
    hinge('pig', [0, -0.12], [0.23, -0.21], [0.54, 0.14], [1, -0.12]),
    hinge('curls', [0, 0.21], [0.35, -0.11], [0.6, 0.27], [1, 0.21]),
    heave('curls', [0, 6], [0.23, 1], [0.54, -4], [1, 6]),
    hinge(
      'fork',
      [0, -0.76],
      [0.29, -0.18],
      [0.53, -0.82],
      [0.7, 0.23],
      [1, -0.76],
    ),
    hinge('pitch', [0, 0.39], [0.43, -0.49], [0.73, 0.87], [1, 0.39]),
  ],
  near: [
    across('curls', [0, 0], [0.37, 5], [0.63, -4], [1, 4]),
    hinge('fork', [0, 0], [0.46, 0.14, SNAP], [0.7, -0.32], [1, 0.05]),
    hinge('pitch', [0, 0], [0.42, -0.27], [0.76, 0.22], [1, -0.18]),
  ],
};

/** A key fights the hen, a gold collar slips down a spring and a pig strikes two tuning forks. */
export const WOUND = { springChicken, poultrygeist, midwife };
