import { FAR_LIMB, tread } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const pieClown: PlayerPlan = {
  id: 'pieclown',
  facing: -1,
  cycle: { stride: 95 },
  contact: ['suit', -21, 14],
  joints: [
    ['suit', 'root', 0, 4, 1, 57, 1],
    ['grin', 'suit', 1, -6, -19, 60, 3, [131, 202]],
    ['blame', 'suit', 2, -14, -9, 53, 2, [250, 195]],
    ['redirect', 'suit', 2, 15, -9, -44, 0, [250, 195], 0, FAR_LIMB],
    ['left', 'root', 3, -11, 19, 44, 0, [216, 61]],
    ['right', 'root', 3, 20, 19, 44, -1, [216, 61], 0, FAR_LIMB],
  ],
  run: [
    ...tread('left', 'right', -0.28, -3, 8, 3, -5),
    heave('suit', [0, -2], [0.2, 2], [0.48, -2], [0.69, 3], [1, -2]),
    hinge('suit', [0, -0.06], [0.52, 0.09], [1, -0.06]),
    hinge(
      'grin',
      [0, 0.19],
      [0.27, -0.19],
      [0.6, 0.11],
      [0.8, -0.09],
      [1, 0.19],
    ),
    hinge('blame', [0, -0.65], [0.38, -0.02], [0.68, -0.42], [1, -0.65]),
    hinge('redirect', [0, -0.15], [0.47, 0.97], [1, -0.15]),
  ],
  near: [
    across('blame', [0, 0], [0.24, 7, SNAP], [0.53, -4], [1, -2]),
    hinge(
      'blame',
      [0, 0],
      [0.31, -0.75, SNAP],
      [0.5, 0.28],
      [0.83, 0.09],
      [1, -0.21],
    ),
    hinge('redirect', [0, 0], [0.39, -1.24], [1, 0.24]),
    hinge('grin', [0, 0], [0.37, 0.11, SNAP], [0.62, -0.39], [1, -0.21]),
    across('grin', [0, 0], [0.31, 5], [0.58, -6], [1, 0]),
  ],
};

const exposed: PlayerPlan = {
  id: 'exposed',
  facing: -1,
  cycle: { stride: 69 },
  contact: ['pants', -27, 6],
  joints: [
    ['pants', 'root', 0, 2, 7, 72, 2],
    ['blush', 'pants', 1, -4, -16, 75, 3, [144, 202]],
    ['trunk', 'blush', 2, -8, -11, 47, 4, [242, 176], -0.93],
    ['foot', 'root', 3, -14, 22, 31, 1, [154, 46]],
    ['toe', 'root', 3, 19, 22, 31, 0, [154, 46], 0, FAR_LIMB],
  ],
  run: [
    ...tread('foot', 'toe', -0.41, -3, 10, 0.5, -1),
    hinge('pants', [0, -0.14], [0.51, 0.12], [1, -0.14]),
    heave('pants', [0, -2], [0.17, 2], [0.43, -2], [0.63, 1], [1, -2]),
    across('blush', [0, 2], [0.26, -5], [0.73, 4], [1, 2]),
    hinge('blush', [0, 0.24], [0.48, -0.26], [1, 0.24]),
    hinge(
      'trunk',
      [0, 0.23],
      [0.27, -0.3],
      [0.5, 0.32],
      [0.78, -0.18],
      [1, 0.23],
    ),
  ],
  near: [
    hinge('trunk', [0, 0], [0.18, 0.45], [0.57, -0.73], [1, -1.49]),
    heave('blush', [0, 0], [0.29, -4, OVERSHOOT], [0.58, 6], [1, -3]),
    hinge('blush', [0, 0], [0.51, -0.24], [1, 0.29]),
    across('pants', [0, 0], [0.28, -3], [0.71, 3], [1, -5]),
  ],
};

const ballerina: PlayerPlan = {
  id: 'ballerina',
  facing: -1,
  cycle: { stride: 132 },
  contact: ['tutu', -23, 10],
  joints: [
    ['tutu', 'root', 0, 1, -3, 66, 2],
    ['diva', 'tutu', 1, -2, -18, 51, 3, [180, 219]],
    ['port', 'tutu', 2, -12, -13, -48, 0, [49, 158], 0, FAR_LIMB],
    ['starboard', 'tutu', 2, 10, -14, 52, 1, [49, 158]],
    ['pointe', 'tutu', 3, -7, 13, 43, 0, [145, 36]],
    ['leap', 'tutu', 3, 8, 14, 43, -1, [145, 36], 0, FAR_LIMB],
  ],
  run: [
    heave(
      'tutu',
      [0, 0],
      [0.09, 1, SNAP],
      [0.47, -17, HEAVE],
      [0.88, 0],
      [1, 0],
    ),
    hinge('tutu', [0, -0.08], [0.39, 0.09], [0.78, -0.11], [1, -0.08]),
    hinge('diva', [0, -0.14], [0.19, 0.13], [0.71, -0.04], [1, -0.14]),
    hinge(
      'pointe',
      [0, -0.07],
      [0.11, 0.22],
      [0.58, 1.2],
      [0.83, 0.27],
      [1, -0.07],
    ),
    hinge(
      'leap',
      [0, 0.42],
      [0.18, -0.83],
      [0.49, -1.35],
      [0.84, 0.02],
      [1, 0.42],
    ),
    hinge('port', [0, -0.96], [0.45, 0.25], [1, -0.96]),
    hinge('starboard', [0, 0.45], [0.54, -0.77], [1, 0.45]),
  ],
  near: [
    hinge('port', [0, 0], [0.38, 0.32], [0.77, 0.63], [1, 0.41]),
    hinge('starboard', [0, 0], [0.35, 0.54], [0.82, -0.66], [1, -0.49]),
    hinge('diva', [0, 0], [0.47, 0.38], [0.84, -0.19], [1, 0.16]),
    hinge('leap', [0, 0], [0.84, -0.42], [1, -0.82]),
    across('diva', [0, 0], [0.45, 3], [1, -4]),
  ],
};

/** The clown assigns blame, the elephant tries to cover up, and the diva leaps into the splits. */
export const BIG_TOP = { pieClown, exposed, ballerina };
