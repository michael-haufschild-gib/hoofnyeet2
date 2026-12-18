import { FAR_LIMB } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const plungedPuffer: PlayerPlan = {
  id: 'plungedpuffer',
  facing: -1,
  cycle: { period: 0.39 },
  contact: ['spines', -34, -5],
  joints: [
    ['spines', 'root', 0, 2, -7, 97, 1],
    ['eyes', 'spines', 1, -8, -10, 68, 2],
    ['handle', 'spines', 2, -17, 6, 51, 3, [229, 145]],
    ['fins', 'spines', 3, 31, 1, 47, 0, [54, 134]],
  ],
  run: [
    heave('spines', [0, 0], [0.43, -8], [0.83, 3], [1, 0]),
    hinge('spines', [0, 0.08], [0.46, -0.13], [1, 0.08]),
    hinge(
      'fins',
      [0, 0.27],
      [0.27, -0.32],
      [0.56, 0.39],
      [0.8, -0.22],
      [1, 0.27],
    ),
    hinge('eyes', [0, -0.18], [0.49, 0.14], [1, -0.18]),
    across('handle', [0, -2], [0.18, 5], [0.42, -3], [0.73, 3], [1, -2]),
    hinge('handle', [0, -0.15], [0.4, 0.17], [0.68, -0.25], [1, -0.15]),
  ],
  near: [
    across('handle', [0, 0], [0.31, -11, SNAP], [0.49, 11], [0.73, -6], [1, 4]),
    hinge('handle', [0, 0], [0.38, 0.23], [0.71, -0.34], [1, -0.18]),
    heave('eyes', [0, 0], [0.32, 4, OVERSHOOT], [0.64, -11], [1, -3]),
    across('eyes', [0, 0], [0.34, 6], [0.69, -6], [1, -4]),
    hinge('fins', [0, 0], [0.44, 0.48], [0.76, -0.47], [1, 0.14]),
  ],
};

const shrimpBath: PlayerPlan = {
  id: 'shrimpbath',
  facing: -1,
  cycle: { stride: 112 },
  contact: ['bowl', -32, 9],
  joints: [
    ['bowl', 'root', 0, 1, -2, 80, 2],
    ['scampi', 'bowl', 1, -15, 3, 54, 4, [139, 246]],
    ['royal', 'bowl', 2, 17, -14, 49, 3, [133, 238]],
    ['castor', 'root', 3, -14, 34, 28, 0],
    ['wheel', 'root', 3, 17, 34, 28, 0],
  ],
  run: [
    hinge('castor', [0, -0.16], [0.35, 0.1], [0.6, -0.09], [1, -0.16]),
    hinge('wheel', [0, 0.15], [0.41, -0.24], [0.78, 0.06], [1, 0.15]),
    hinge('bowl', [0, -0.04], [0.43, 0.07], [1, -0.04]),
    heave('bowl', [0, 0], [0.26, -2], [0.48, 1], [0.77, -3], [1, 0]),
    hinge('scampi', [0, -0.17], [0.34, 0.14], [0.75, -0.32], [1, -0.17]),
    hinge('royal', [0, 0.14], [0.36, -0.22], [0.81, 0.32], [1, 0.14]),
    heave('royal', [0, -3], [0.34, 5], [0.67, -4], [1, -3]),
    heave('scampi', [0, 3], [0.32, -4], [0.78, 4], [1, 3]),
  ],
  near: [
    heave('royal', [0, 0], [0.28, 9, SNAP], [0.54, -6], [1, 2]),
    hinge('royal', [0, 0], [0.36, -0.26], [0.56, 0.47], [1, -0.14]),
    across('scampi', [0, 0], [0.37, 5], [0.68, -6], [1, -2]),
    hinge('scampi', [0, 0], [0.29, 0.24, SNAP], [0.55, -0.44], [1, -0.11]),
    heave('scampi', [0, 0], [0.38, -4], [0.67, 6], [1, -2]),
  ],
};

const cactusCrab: PlayerPlan = {
  id: 'cactuscrab',
  facing: -1,
  cycle: { period: 0.42 },
  contact: ['cactus', -26, 15],
  joints: [
    ['cactus', 'root', 0, 1, 6.2, 76, 1],
    ['king', 'cactus', 1, -4, -13, 62, 3, [158, 179]],
    ['crush', 'cactus', 2, -23, 1, -47, 2, [193, 233]],
    ['snap', 'cactus', 2, 21, 2, 50, 2, [187, 227]],
    ['heel', 'cactus', 3, -20, 17, 34, 0, [143, 60], 0, FAR_LIMB],
    ['toe', 'cactus', 3, 20, 17, -34, 0, [143, 60]],
  ],
  run: [
    heave(
      'cactus',
      [0, 0],
      [0.09, 1, SNAP],
      [0.45, -17, HEAVE],
      [0.91, 0],
      [1, 0],
    ),
    hinge('cactus', [0, -0.07], [0.42, 0.21], [0.76, -0.13], [1, -0.07]),
    hinge('king', [0, 0.13], [0.26, -0.2], [0.64, 0.07], [1, 0.13]),
    hinge('crush', [0, -0.72], [0.29, -0.34], [0.73, -0.94], [1, -0.72]),
    hinge('snap', [0, 0.37], [0.26, 1.04], [0.68, 0.4], [1, 0.37]),
    hinge('heel', [0, 0.23], [0.35, 1.41], [0.79, 0.28], [1, 0.23]),
    hinge('toe', [0, -0.16], [0.49, -1.17], [0.79, -0.68], [1, -0.16]),
  ],
  near: [
    heave('king', [0, 0], [0.32, 7, SNAP], [0.54, -9], [1, 4]),
    hinge('crush', [0, 0], [0.36, 0.37], [0.61, -0.78], [1, -0.35]),
    hinge('snap', [0, 0], [0.28, -0.43], [0.59, 0.78], [1, 0.41]),
    across('king', [0, 0], [0.31, 3], [0.67, -6], [1, -3]),
  ],
};

/** Suction-induced whiplash, a fight for the throne and an ill-advised royal perch. */
export const BATHERS = { plungedPuffer, shrimpBath, cactusCrab };
