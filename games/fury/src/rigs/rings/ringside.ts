import { FAR_LIMB } from '../players/steps';
import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const topHat: PlayerPlan = {
  id: 'tophat',
  facing: -1,
  cycle: { period: 0.57 },
  contact: ['silk', -16, 8],
  joints: [
    ['silk', 'root', 0, 0, 17, 70, 3],
    ['bunny', 'silk', 1, 0, -21, 44, 2, [145, 238]],
    ['lop', 'bunny', 2, -8, -24, -30, 0, [70, 246], 0, FAR_LIMB],
    ['ear', 'bunny', 2, 7, -24, 34, 1, [70, 246]],
    ['wand', 'silk', 3, 22, -15, 42, 1, [66, 240]],
  ],
  run: [
    heave(
      'silk',
      [0, -1],
      [0.1, 0, SNAP],
      [0.46, -13, HEAVE],
      [0.91, 0],
      [1, -1],
    ),
    hinge('silk', [0, -0.03], [0.34, 0.21], [0.67, -0.18], [1, -0.03]),
    heave('bunny', [0, -4], [0.27, 4], [0.74, -5], [1, -4]),
    hinge('bunny', [0, 0.12], [0.41, -0.18], [0.8, 0.24], [1, 0.12]),
    hinge('lop', [0, 0.39], [0.43, -0.59], [0.89, 0.55], [1, 0.39]),
    hinge('ear', [0, -0.57], [0.39, 0.62], [0.8, -0.76], [1, -0.57]),
    hinge('wand', [0, 0.56], [0.19, -0.36], [0.69, 0.14], [1, 0.56]),
  ],
  near: [
    heave(
      'bunny',
      [0, 0],
      [0.29, 14, OVERSHOOT],
      [0.61, -2],
      [0.83, -3],
      [1, 17],
    ),
    hinge('lop', [0, 0], [0.37, 0.65], [0.68, -0.14], [1, 0.73]),
    hinge('ear', [0, 0], [0.39, -0.7], [0.7, 0.61], [1, -0.34]),
    hinge('wand', [0, 0], [0.31, 0.37], [0.65, -0.53], [1, 0.46]),
  ],
};

const aquaPenguin: PlayerPlan = {
  id: 'aquapenguin',
  facing: -1,
  cycle: { stride: 129 },
  contact: ['tux', -18, -12],
  joints: [
    ['tux', 'root', 0, 0, 13, 55, 1, [143, 261]],
    ['sphere', 'root', 3, 0, 28, 41, -1],
    ['goggles', 'tux', 1, -4, -33, 49, 3, [174, 217]],
    ['tip', 'tux', 2, -16, -29, -39, 0, [57, 104], 0, FAR_LIMB],
    ['flipper', 'tux', 2, 16, -30, 45, 2, [57, 104]],
  ],
  run: [
    hinge('sphere', [0, 0, 'linear'], [1, -Math.PI * 2]),
    hinge('tux', [0, 0.21], [0.46, -0.19], [1, 0.21]),
    hinge('goggles', [0, -0.18], [0.28, 0.17], [0.7, -0.05], [1, -0.18]),
    heave('goggles', [0, 0], [0.48, 5], [0.73, -3], [1, 0]),
    hinge(
      'flipper',
      [0, 0.74],
      [0.31, -0.82],
      [0.62, 0.87],
      [0.81, -0.59],
      [1, 0.74],
    ),
    hinge(
      'tip',
      [0, -0.94],
      [0.27, 0.76],
      [0.52, -0.56],
      [0.84, 0.51],
      [1, -0.94],
    ),
  ],
  near: [
    hinge('tux', [0, 0], [0.36, 0.24], [0.71, -0.29], [1, 0.21]),
    hinge('goggles', [0, 0], [0.47, -0.43], [0.77, 0.54], [1, -0.16]),
    hinge('tip', [0, 0], [0.42, -0.38], [1, 0.53]),
    hinge('flipper', [0, 0], [0.73, -0.76], [1, 0.51]),
  ],
};

const beachBall: PlayerPlan = {
  id: 'beachball',
  facing: -1,
  cycle: { stride: 265 },
  contact: ['root', -36, 5],
  joints: [
    ['spin', 'root', 0, 0, 2, 97, 1],
    ['stare', 'root', [1, 3], -10, -9, 70, 3],
    ['gasp', 'stare', [null, 2], 0, 30, 27, 2],
  ],
  run: [
    hinge('spin', [0, 0, 'linear'], [1, -Math.PI * 2]),
    heave('root', [0, 0], [0.26, -7], [0.46, 0], [0.76, -10], [1, 0]),
    hinge('stare', [0, -0.07], [0.39, 0.14], [0.65, -0.24], [1, -0.07]),
    heave('stare', [0, 2], [0.25, -4], [0.53, 4], [0.9, -1], [1, 2]),
    hinge('gasp', [0, 0.16], [0.25, -0.18], [0.72, 0.25], [1, 0.16]),
  ],
  near: [
    reveal('stare', [0, 1], [0.55, 3]),
    reveal('gasp', [0, 2], [0.55, null]),
    heave('stare', [0, 0], [0.51, 0, SNAP], [0.66, 7], [1, 4]),
    across('stare', [0, 0], [0.26, 10], [0.53, 5, SNAP], [0.71, -9], [1, -4]),
    hinge('stare', [0, 0], [0.37, 0.19], [0.64, -0.35], [1, 0.04]),
    heave('gasp', [0, 2], [0.28, 6], [0.54, -4]),
  ],
};

/** A vanishing rabbit, a panicked balancing act and a beach ball watching the world turn. */
export const RINGSIDE = { topHat, aquaPenguin, beachBall };
