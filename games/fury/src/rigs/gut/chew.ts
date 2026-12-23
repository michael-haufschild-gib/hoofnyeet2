import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard } from '../players/steps';
import { HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const molar: PlayerPlan = {
  id: 'molar',
  facing: -1,
  cycle: { period: 0.45 },
  contact: ['rooted', -24, -1],
  joints: [
    ['rooted', 'root', [0, 1], 0, 0, 98, 1],
    ['eyes', 'rooted', 2, -6, -14, 62, 3],
    ['wail', 'rooted', 3, -4, 10, 49, 2],
  ],
  run: [
    hinge('rooted', [0, -0.04], [0.48, 0.11], [0.76, -0.12], [1, -0.04]),
    hinge('eyes', [0, 0.21], [0.45, -0.17], [0.83, 0.27], [1, 0.21]),
    across('eyes', [0, 3], [0.26, -3], [0.65, 4], [1, 3]),
    heave('eyes', [0, 3], [0.39, -5], [0.76, 4], [1, 3]),
    heave('wail', [0, -2], [0.39, 5], [0.86, -5], [1, -2]),
    hinge('wail', [0, -0.26], [0.38, 0.29], [0.78, -0.32], [1, -0.26]),
  ],
  near: [
    reveal('rooted', [0, 1], [0.48, 0]),
    across('wail', [0, 4], [0.39, 9, SNAP], [0.73, -4], [1, 0]),
    hinge('eyes', [0, 0], [0.42, -0.22], [0.72, 0.18], [1, -0.07]),
    heave('eyes', [0, 0], [0.37, 5], [0.81, -5], [1, -2]),
  ],
};

const donutGut: PlayerPlan = {
  id: 'donutgut',
  facing: -1,
  cycle: { period: 0.48 },
  contact: ['pants', -34, 11],
  joints: [
    ['pants', 'root', 0, 1, -8, 84, 2],
    ['lick', 'pants', 1, -2, -6, 66, 3],
    ['glaze', 'pants', 2, -23, 3, -47, 4, [102, 247], -0.19],
    ['icing', 'pants', 2, 25, 5, 48, 4, [102, 247], 0.09],
    ['skip', 'root', 3, -13, 13, 43, 1, [149, 52]],
    ['jump', 'root', 3, 12, 13, 43, 0, [149, 52], 0, FAR_LIMB],
  ],
  run: [
    springboard(18),
    hinge('pants', [0, 0.03], [0.39, -0.19], [0.74, 0.18], [1, 0.03]),
    hinge('lick', [0, -0.07], [0.49, 0.23], [1, -0.07]),
    hinge('glaze', [0, 0.49], [0.33, -0.39], [0.64, 0.57], [1, 0.49]),
    hinge('icing', [0, 0.41], [0.29, -0.51], [0.68, 0.59], [1, 0.41]),
    hinge('skip', [0, 0.03], [0.38, 0.91], [0.77, -0.28], [1, 0.03]),
    hinge('jump', [0, -0.06], [0.49, -1.09], [0.77, 0.44], [1, -0.06]),
  ],
  near: [
    hinge('glaze', [0, 0], [0.37, 0.72], [0.58, -0.22], [1, -0.19]),
    hinge('icing', [0, 0], [0.4, 0.31, HEAVE], [0.67, -0.77], [1, 0.21]),
    across('lick', [0, 0], [0.37, -8], [0.65, 10, SNAP], [1, -5]),
    hinge('lick', [0, 0], [0.34, -0.21], [0.68, 0.19], [1, -0.27]),
  ],
};

const looAngel: PlayerPlan = {
  id: 'looangel',
  facing: -1,
  cycle: { period: 0.56 },
  contact: ['china', -25, 1],
  joints: [
    ['china', 'root', 0, -4, -12, 86, 2],
    ['cry', 'china', 2, -5, 6, 59, 3],
    ['wing', 'china', 1, 23, 9, 64, 1, [56, 113], -0.84],
    ['flap', 'china', 1, -20, 8, -53, 0, [56, 113], 0.77, FAR_LIMB],
    ['suction', 'china', 3, 21, 21, 61, 4, [60, 199], -0.26],
  ],
  run: [
    heave('china', [0, -2], [0.27, 5], [0.72, -7], [1, -2]),
    hinge('china', [0, 0.13], [0.42, -0.17], [1, 0.13]),
    hinge(
      'wing',
      [0, -0.49, LATE_SWEEP],
      [0.39, 0.96],
      [0.58, 0.68],
      [1, -0.49],
    ),
    hinge(
      'flap',
      [0, 0.44, LATE_SWEEP],
      [0.41, -0.86],
      [0.67, -0.41],
      [1, 0.44],
    ),
    hinge('suction', [0, 0.33], [0.33, -0.29], [0.76, 0.17], [1, 0.33]),
    heave('cry', [0, 1], [0.31, -5], [0.68, 4], [1, 1]),
  ],
  near: [
    hinge(
      'suction',
      [0, 0],
      [0.29, 0.33, OVERSHOOT],
      [0.55, -0.74],
      [1, -0.16],
    ),
    across('cry', [0, 0], [0.34, 7], [0.66, -5], [1, -2]),
    hinge('cry', [0, 0], [0.54, -0.21], [1, 0.09]),
    heave('china', [0, 0], [0.46, -10], [0.81, 3], [1, 0]),
  ],
};

/** A shrieking molar, alternating mouthfuls of icing and the patron saint of blocked drains. */
export const CHEW = { molar, donutGut, looAngel };
