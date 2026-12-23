import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';
import { FAR_LIMB, tread } from '../players/steps';

const eggatha: PlayerPlan = {
  id: 'eggatha',
  facing: 1,
  cycle: { period: 0.32 },
  contact: ['breast', 23, 5],
  joints: [
    ['breast', 'root', 0, -5, -10, 70, 2],
    ['cackle', 'breast', 1, 20, -6, 58, 3, [115, 222]],
    ['flurry', 'breast', 2, -3, -6, 65, 4, [246, 240]],
    ['gust', 'breast', 2, 15, -10, 58, 0, [246, 240], 0, FAR_LIMB],
    ['scratch', 'breast', 3, 7, 15, 30, 1, [85, 58]],
    ['claw', 'breast', 3, -9, 14, 28, 0, [85, 58], 0, FAR_LIMB],
  ],
  run: [
    hinge(
      'flurry',
      [0, 0.55, LATE_SWEEP],
      [0.31, -1.18],
      [0.54, -0.78],
      [0.79, 0.28],
      [1, 0.55],
    ),
    hinge(
      'gust',
      [0, 0.8, LATE_SWEEP],
      [0.37, -0.6],
      [0.55, -0.25],
      [0.85, 1],
      [1, 0.8],
    ),
    heave('breast', [0, 4], [0.16, 8, SNAP], [0.57, -8], [1, 4]),
    hinge('breast', [0, -0.09], [0.4, 0.11], [1, -0.09]),
    hinge('cackle', [0, -0.26], [0.29, 0.16], [0.63, 0.03], [1, -0.26]),
    hinge('scratch', [0, -0.36], [0.5, 0.96], [1, -0.36]),
    hinge('claw', [0, 1.01], [0.44, -0.31], [1, 1.01]),
  ],
  near: [
    hinge('breast', [0, 0], [0.41, -0.13], [0.89, 0.24], [1, 0.13]),
    heave('breast', [0, -6], [0.38, -17], [0.88, 12], [1, 9]),
    across('cackle', [0, -3], [0.52, -7, OVERSHOOT], [0.86, 4], [1, 3]),
    hinge('scratch', [0, 0], [0.59, 0.27], [0.86, -0.49], [1, -0.32]),
  ],
};

const porkchop: PlayerPlan = {
  id: 'porkchop',
  facing: 1,
  cycle: { period: 0.49 },
  contact: ['doughnut', 28, 4],
  joints: [
    ['doughnut', 'root', 0, -8, -7, 84, 1],
    ['snout', 'doughnut', [1, 3], 24, -14, 69, 3, [130, 184]],
    ['left', 'doughnut', 2, -11, 0, 57, 2, [228, 228]],
    ['right', 'doughnut', 2, 4, -14, 52, 0, [228, 228], 0, FAR_LIMB],
  ],
  run: [
    hinge(
      'left',
      [0, 0.26, LATE_SWEEP],
      [0.2, -0.92],
      [0.48, 0.07],
      [0.63, 0.17],
      [0.76, -0.52],
      [1, 0.26],
    ),
    hinge(
      'right',
      [0, 0.61, LATE_SWEEP],
      [0.24, -0.4],
      [0.6, 0.56],
      [0.79, -0.21],
      [1, 0.61],
    ),
    hinge('doughnut', [0, 0.13], [0.42, -0.16], [0.67, 0.09], [1, 0.13]),
    heave(
      'doughnut',
      [0, 2],
      [0.09, 4],
      [0.44, -11],
      [0.7, -1],
      [0.84, -4],
      [1, 2],
    ),
    hinge('snout', [0, -0.14], [0.41, 0.18], [0.76, 0.01], [1, -0.14]),
  ],
  near: [
    reveal('snout', [0, 1], [0.44, 3]),
    hinge('snout', [0, 0], [0.36, 0.09, SNAP], [0.51, -0.35], [1, -0.08]),
    heave(
      'doughnut',
      [0, -2],
      [0.43, 4, OVERSHOOT],
      [0.69, -13, HEAVE],
      [1, 12],
    ),
    across('snout', [0, 0], [0.44, 1], [0.52, -6], [1, -3]),
  ],
};

const fireGoose: PlayerPlan = {
  id: 'firegoose',
  facing: 1,
  cycle: { stride: 89 },
  contact: ['tail', 30, 7],
  joints: [
    ['tail', 'root', 0, -9, 8, 80, 1],
    ['throat', 'tail', 1, 19, -1, 61, 2, [62, 243]],
    ['helmet', 'throat', 3, 8, -36, 56, 3, [145, 200]],
    ['sprint', 'root', 2, -13, 22, 35, 0, [71, 46]],
    ['lunge', 'root', 2, 3, 22, 35, -1, [71, 46], 0, FAR_LIMB],
  ],
  run: [
    ...tread('sprint', 'lunge', 0.6, 4, 10, 7, -3),
    heave('tail', [0, -4], [0.12, 0], [0.41, -5], [0.67, 1], [1, -4]),
    hinge('tail', [0, -0.11], [0.48, 0.05], [1, -0.11]),
    hinge(
      'throat',
      [0, 0.12],
      [0.33, -0.12],
      [0.62, 0.07],
      [0.78, -0.09],
      [1, 0.12],
    ),
    heave(
      'helmet',
      [0, -1],
      [0.25, -3],
      [0.43, 1],
      [0.72, -2],
      [0.93, 0],
      [1, -1],
    ),
    hinge('helmet', [0, 0.11], [0.41, -0.19], [0.74, 0.2], [1, 0.11]),
  ],
  near: [
    hinge('throat', [0, 0], [0.36, -0.19], [0.8, 0.24], [1, 0.28]),
    across('helmet', [0, 0], [0.42, 1], [0.78, -4], [1, -4]),
    hinge('helmet', [0, 0], [0.5, 0, SNAP], [0.84, -0.31], [1, -0.28]),
  ],
};

/** A panicked clutch, a double downstroke and a helmet one stride from falling off. */
export const WINGNUTS = { eggatha, porkchop, fireGoose };
