import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { EARLY_SWEEP, HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const coffinLid: PlayerPlan = {
  id: 'coffinlid',
  facing: -1,
  cycle: { period: 0.53 },
  contact: ['box', -35, 9],
  crown: ['lid', -42, -20],
  joints: [
    ['box', 'root', 0, 0, 13, 103, 2],
    ['lid', 'box', 1, 35, -12, 100, 5, [242, 95]],
    ['eyes', 'box', 3, -22, -10, 39, 3, [152, 136], -0.28],
    ['hand', 'box', 2, 1, 1, 36, 4, [141, 201], 0.15],
  ],
  run: [
    hinge('box', [0, -0.02], [0.41, 0.04], [1, -0.02]),
    hinge(
      'lid',
      [0, 0.04],
      [0.12, 0.13, EARLY_SWEEP],
      [0.36, 1.47],
      [0.72, 1.34, LATE_SWEEP],
      [0.89, 0.02],
      [1, 0.04],
    ),
    heave(
      'eyes',
      [0, 5],
      [0.29, -11],
      [0.63, -7, LATE_SWEEP],
      [0.88, 5],
      [1, 5],
    ),
    across('eyes', [0, 4], [0.33, -4, EARLY_SWEEP], [0.6, -2], [1, 4]),
    hinge('hand', [0, -0.21], [0.39, 0.24], [0.67, -0.31], [1, -0.21]),
    heave(
      'hand',
      [0, 3],
      [0.34, -8],
      [0.59, -11, LATE_SWEEP],
      [0.82, 3],
      [1, 3],
    ),
  ],
  near: [
    hinge('lid', [0, 0], [0.24, 0.17], [0.56, -0.02], [1, 0.09]),
    hinge('eyes', [0, 0], [0.39, 0.22, EARLY_SWEEP], [0.65, -0.12], [1, -0.04]),
    across('hand', [0, 0], [0.53, -2], [0.78, 6], [1, -1]),
    hinge('hand', [0, -0.17], [0.34, 0.36], [1, 0.13]),
  ],
};

const eggTray: PlayerPlan = {
  id: 'eggtray',
  facing: -1,
  cycle: { period: 0.46 },
  contact: ['tray', -35, 2],
  crown: ['yolk', 4, -36],
  joints: [
    ['tray', 'root', 0, 0, 21, 107, 1],
    ['white', 'tray', 1, -4, -5, 89, 2],
    ['yolk', 'white', 2, -4, -13, 56, 3],
    ['fork', 'tray', 3, 6, -3, 58, 4, [40, 234], -0.12],
  ],
  run: [
    hinge('tray', [0, 0.02], [0.49, -0.04], [1, 0.02]),
    across('white', [0, 1], [0.43, -4], [0.79, 4], [1, 1]),
    across('yolk', [0, 6], [0.38, -10], [0.71, 9], [1, 6]),
    heave('yolk', [0, 3], [0.31, -6], [0.53, -4, HEAVE], [0.82, 4], [1, 3]),
    hinge('yolk', [0, -0.22], [0.34, 0.29], [0.77, -0.37], [1, -0.22]),
    hinge(
      'fork',
      [0, 0.14],
      [0.23, 0.37, LATE_SWEEP],
      [0.41, -0.82],
      [0.71, 0.51],
      [1, 0.14],
    ),
    heave('fork', [0, 4], [0.31, 0], [0.45, 3], [0.74, -8], [1, 4]),
  ],
  near: [
    hinge('fork', [0, 0], [0.36, -0.21], [0.62, 0.24], [1, 0.08]),
    across('yolk', [0, 0], [0.56, 6], [1, -2]),
    hinge(
      'yolk',
      [0, -0.08],
      [0.46, 0.24, OVERSHOOT],
      [0.72, -0.12],
      [1, 0.11],
    ),
  ],
};

const grill: PlayerPlan = {
  id: 'grill',
  facing: -1,
  cycle: { period: 0.4 },
  contact: ['iron', -34, 7],
  crown: ['smoke', 1, -55],
  joints: [
    ['iron', 'root', 0, 0, 18, 102, 1, [144, 144], 0.32],
    ['wurst', 'iron', 1, -6, -3, 69, 3],
    ['smoke', 'wurst', 2, 17, -8, 69, 2, [131, 233], -0.32],
    ['flame', 'iron', 3, -17, -4, 55, 4, [150, 238], -0.42],
  ],
  run: [
    hinge('iron', [0, -0.03], [0.51, 0.05], [1, -0.03]),
    hinge('wurst', [0, 0.04], [0.47, -0.25], [0.79, 0.22], [1, 0.04]),
    heave('wurst', [0, 0], [0.31, -7, HEAVE], [0.57, 3], [0.76, -4], [1, 0]),
    hinge('smoke', [0, 0.14], [0.37, 0.31], [0.76, -0.43], [1, 0.14]),
    heave('smoke', [0, -1], [0.39, 5], [0.69, -9], [1, -1]),
    hinge(
      'flame',
      [0, -0.31],
      [0.23, 0.16],
      [0.47, -0.4],
      [0.81, 0.39],
      [1, -0.31],
    ),
    heave('flame', [0, -3], [0.37, 7, SNAP], [0.71, -9], [1, -3]),
  ],
  near: [
    across('flame', [0, 0], [0.48, 17], [1, -1]),
    hinge('smoke', [0, 0], [0.36, -0.41], [0.69, 0.19], [1, -0.09]),
    hinge('flame', [0, 0.24], [0.33, -0.26], [1, 0.1]),
  ],
};

/** A live burial, a yolk dodging the fork and a sausage coughing up a ghost. */
export const CATERING = { coffinLid, eggTray, grill };
