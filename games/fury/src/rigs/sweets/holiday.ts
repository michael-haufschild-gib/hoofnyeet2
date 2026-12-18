import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { springboard, strut } from '../players/steps';

const swissPirate: PlayerPlan = {
  id: 'swisspirate',
  facing: -1,
  contact: ['roll', -19, 5],
  cycle: { stride: 85 },
  joints: [
    ['roll', 'root', 0, 1, 6, 77, 2],
    ['captain', 'roll', 1, -3, -19, -66, 4, [162, 202]],
    ['cutlass', 'roll', 2, -20, 6, 54, 5, [135, 223], -0.21],
    ['shoe', 'root', 3, -7, 17, 34, 1, [203, 26]],
    ['boot', 'root', 3, 10, 17, 34, 0, [203, 26], 0, 0xb9a9e1ff],
  ],
  run: [
    ...strut(8, 0.36, 10),
    hinge('roll', [0, 0.08], [0.57, -0.11], [1, 0.08]),
    heave('roll', [0, 1], [0.31, -3], [0.53, 1], [0.8, -4], [1, 1]),
    hinge('captain', [0, 0.14], [0.45, -0.12], [1, 0.14]),
    hinge('cutlass', [0, -0.31], [0.55, 0.08], [1, -0.31]),
  ],
  near: [
    hinge(
      'cutlass',
      [0, 0],
      [0.38, 0.23, HEAVE],
      [0.63, -1.34, OVERSHOOT],
      [0.91, -0.16],
      [1, -0.26],
    ),
    across('cutlass', [0, 1], [0.44, -4], [0.66, -6], [1, -3]),
    hinge('captain', [0, 0], [0.46, 0.23], [0.66, -0.14], [1, 0]),
  ],
};

const icingSteak: PlayerPlan = {
  id: 'icingsteak',
  facing: -1,
  contact: ['steak', -35, -6],
  cycle: { stride: 110 },
  joints: [
    ['steak', 'root', 0, -2, 1, 99, 1],
    ['slurp', 'steak', 1, -8, 0, 56, 3],
    ['elbow', 'steak', 3, -14, 0, 61, 4, [47, 76]],
    ['icing', 'elbow', 2, 34, 9, 47, 5, [111, 79]],
  ],
  run: [
    springboard(10),
    hinge('steak', [0, -0.05], [0.35, 0.11], [0.77, -0.16], [1, -0.05]),
    hinge('elbow', [0, 0.18], [0.42, -0.32], [0.69, 0.12], [1, 0.18]),
    hinge('icing', [0, -0.23], [0.38, 0.23], [0.84, -0.31], [1, -0.23]),
    heave('slurp', [0, 2], [0.43, -3], [0.83, 1], [1, 2]),
  ],
  near: [
    hinge('elbow', [0, 0], [0.51, -0.14], [0.73, -0.34], [1, -0.21]),
    hinge('icing', [0, 0], [0.42, -0.12], [0.74, 0.86], [1, 0.4]),
    across('slurp', [0, -2], [0.7, 6], [1, -6]),
    hinge('slurp', [0, 0], [0.46, 0.21], [1, -0.07]),
  ],
};

const toothFairy: PlayerPlan = {
  id: 'toothfairy',
  facing: -1,
  contact: ['pliers', 16, -19],
  cycle: { period: 0.39 },
  joints: [
    ['tutu', 'root', 0, 1, 5, 76, 3],
    ['queen', 'tutu', 1, -4, -19, -66, 4, [143, 209]],
    ['long', 'tutu', 2, 24, 3, -78, 2, [190, 191], 0.11],
    ['short', 'tutu', 2, 14, 3, -60, 1, [190, 191], -0.53],
    ['pliers', 'tutu', 3, -14, 8, -61, 5, [100, 211]],
  ],
  run: [
    heave('tutu', [0, -7], [0.36, -1], [0.75, -13], [1, -7]),
    hinge('tutu', [0, -0.11], [0.59, 0.12], [1, -0.11]),
    hinge('long', [0, -0.29], [0.38, 0.42], [0.63, -0.25], [1, -0.29]),
    hinge('short', [0, -0.3], [0.26, 0.32], [0.74, -0.38], [1, -0.3]),
    hinge('queen', [0, 0.13], [0.4, -0.11], [1, 0.13]),
    hinge('pliers', [0, 0.08], [0.54, -0.27], [1, 0.08]),
  ],
  near: [
    hinge(
      'pliers',
      [0, 0],
      [0.36, 0.24, HEAVE],
      [0.68, -0.68, SNAP],
      [0.94, 0.03],
      [1, 0.11],
    ),
    across('pliers', [0, -1], [0.54, -7], [0.93, -4], [1, -3]),
    hinge('queen', [0, 0], [0.58, 0.08], [1, -0.21]),
  ],
};

/** Three day-trippers armed with a cutlass, a piping bag and extraction forceps. */
export const HOLIDAY = { swissPirate, icingSteak, toothFairy };
