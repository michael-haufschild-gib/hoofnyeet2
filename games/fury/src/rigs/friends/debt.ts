import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const goldMint: PlayerPlan = {
  id: 'goldmint',
  facing: -1,
  cycle: { stride: 99 },
  contact: ['candy', -28, 7],
  joints: [
    ['candy', 'root', 0, -6, -10, 81, 2],
    ['grin', 'root', 1, -11, -9, 59, 4],
    ['hair', 'root', 2, 4, -27, 68, 1, [67, 91], 0.16],
    ['toe', 'root', 3, -10, 19, 44, 1, [228, 92]],
    ['heel', 'root', 3, 16, 18, 44, 0, [228, 92], 0, FAR_LIMB],
  ],
  run: [
    springboard(16),
    hinge('candy', [0, -0.11], [0.44, 0.36], [0.81, -0.21], [1, -0.11]),
    hinge('grin', [0, 0.09], [0.38, -0.17], [0.76, 0.16], [1, 0.09]),
    heave('grin', [0, 4], [0.4, -5], [0.77, 1], [1, 4]),
    hinge(
      'hair',
      [0, -0.31],
      [0.28, 0.06],
      [0.57, 0.31],
      [0.87, -0.39],
      [1, -0.31],
    ),
    hinge('toe', [0, -0.14], [0.41, 0.92], [0.79, -0.33], [1, -0.14]),
    hinge('heel', [0, -0.18], [0.49, -1.43], [0.82, 0.31], [1, -0.18]),
  ],
  near: [
    across('grin', [0, 1], [0.26, 8, SNAP], [0.51, -5], [1, -2]),
    hinge('grin', [0, 0], [0.33, 0.21], [0.76, -0.19], [1, -0.07]),
    hinge('hair', [0, 0], [0.36, 0.18], [0.68, -0.77], [1, -1.11]),
    hinge('heel', [0, 0], [0.49, -0.27], [1, -0.12]),
  ],
};

const debtMint: PlayerPlan = {
  id: 'debtmint',
  facing: -1,
  cycle: { stride: 108 },
  contact: ['swirl', -29, 3],
  joints: [
    ['swirl', 'root', 0, 4, -10, 82, 2],
    ['gasp', 'root', 1, 0, -10, 60, 3],
    ['bill', 'root', 2, 28, 2, 56, 4, [87, 170], 0.18],
    ['toe', 'root', 3, -3, 13, 39, 1, [232, 45]],
    ['heel', 'root', 3, 21, 13, 39, 0, [232, 45], 0, FAR_LIMB],
  ],
  run: [
    springboard(11),
    hinge('swirl', [0, 0.31], [0.49, -0.45], [0.87, 0.43], [1, 0.31]),
    hinge('gasp', [0, -0.17], [0.52, 0.18], [1, -0.17]),
    heave('gasp', [0, 3], [0.49, -4], [1, 3]),
    hinge(
      'bill',
      [0, 0.16],
      [0.22, -0.25],
      [0.44, 0.31],
      [0.77, -0.33],
      [1, 0.16],
    ),
    heave('bill', [0, 2], [0.36, -8], [0.78, 4], [1, 2]),
    hinge('toe', [0, -0.07], [0.48, 0.8], [0.86, -0.33], [1, -0.07]),
    hinge('heel', [0, -0.06], [0.41, -1.31], [0.83, 0.43], [1, -0.06]),
  ],
  near: [
    hinge(
      'bill',
      [0, 0],
      [0.33, 0.37, HEAVE],
      [0.53, -1.05],
      [0.71, -0.97, OVERSHOOT],
      [1, 0.12],
    ),
    across('bill', [0, 1], [0.29, 5], [0.65, -7], [1, 2]),
    across('gasp', [0, 1], [0.55, 6, SNAP], [0.79, -4], [1, -2]),
    hinge('gasp', [0, 0], [0.51, 0.24], [1, -0.14]),
  ],
};

const litTaper: PlayerPlan = {
  id: 'littaper',
  facing: -1,
  cycle: { period: 0.42 },
  contact: ['wax', -15, 6],
  joints: [
    ['wax', 'root', 0, -4, -3, 69, 2],
    ['face', 'wax', 2, -4, -1, 58, 3],
    ['blaze', 'wax', 1, -9, -24, 56, 4, [58, 204], -0.16],
    ['step', 'root', 3, -9, 17, 45, 1, [227, 87]],
    ['kick', 'root', 3, 14, 17, 45, 0, [227, 87], 0, FAR_LIMB],
  ],
  run: [
    springboard(15),
    hinge('wax', [0, -0.14], [0.53, 0.17], [1, -0.14]),
    hinge('face', [0, 0.07], [0.43, -0.15], [0.84, 0.18], [1, 0.07]),
    hinge(
      'blaze',
      [0, -0.21],
      [0.3, 0.22],
      [0.51, -0.31],
      [0.74, 0.28],
      [1, -0.21],
    ),
    hinge('step', [0, 0.06], [0.39, 0.97], [0.76, -0.38], [1, 0.06]),
    hinge('kick', [0, -0.01], [0.54, -1.22], [0.82, 0.23], [1, -0.01]),
  ],
  near: [
    hinge(
      'blaze',
      [0, 0],
      [0.29, 0.15],
      [0.46, -0.69, SNAP],
      [0.78, 0.37],
      [1, 0.06],
    ),
    across('face', [0, 0], [0.33, 6], [0.72, -4], [1, -2]),
    heave('face', [0, 0], [0.37, -5], [0.68, 4], [1, 2]),
    hinge('wax', [0, 0], [0.38, -0.14], [0.75, 0.15], [1, 0.09]),
  ],
};

/** Hair and flame stream in the draught. Only one mint has seen the dental bill. */
export const DEBT = { goldMint, debtMint, litTaper };
