import { across, heave, hinge } from '../joints';
import { FAR_LIMB, springboard, strut, tread } from '../players/steps';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const hamlet: PlayerPlan = {
  id: 'hamlet',
  facing: -1,
  contact: ['tusks', -20, -2],
  cycle: { stride: 115 },
  joints: [
    ['hide', 'root', 0, 11, 1, 80, 2],
    ['tusks', 'hide', 1, -27, -16, 70, 4, [171, 168]],
    ['bone', 'tusks', 3, -11, 8, -45, 5, [69, 194], -0.58],
    ['front', 'root', 2, -5, 14, 43, 3, [162, 55]],
    ['back', 'root', 2, 29, 14, 43, 3, [162, 55]],
    ['outside', 'root', 2, -9, 14, 41, 1, [162, 55], 0, FAR_LIMB],
    ['inside', 'root', 2, 22, 14, 41, 1, [162, 55], 0, FAR_LIMB],
  ],
  run: [
    ...tread('front', 'outside', -0.55, -5, 10, 0, -3),
    ...tread('inside', 'back', -0.53, -6, 11, 0, -3),
    heave('hide', [0, 1], [0.21, -4], [0.53, 2], [0.78, -4], [1, 1]),
    hinge('tusks', [0, 0.1], [0.24, -0.13], [0.67, 0.19], [1, 0.1]),
    hinge(
      'bone',
      [0, -0.18],
      [0.27, 0.21],
      [0.52, -0.44],
      [0.8, 0.23],
      [1, -0.18],
    ),
  ],
  near: [
    across('tusks', [0, 3], [0.39, 4, SNAP], [0.69, -5], [1, -4]),
    hinge('tusks', [0, 0], [0.34, -0.08], [0.63, 0.22], [1, -0.01]),
    hinge(
      'bone',
      [0, 0],
      [0.38, -0.47, HEAVE],
      [0.69, 0.31, OVERSHOOT],
      [1, -0.32],
    ),
  ],
};

const truffle: PlayerPlan = {
  id: 'truffle',
  facing: -1,
  contact: ['cap', -25, 5],
  cycle: { stride: 111 },
  joints: [
    ['stalk', 'root', 1, 2, 23, 51, 2],
    ['leaves', 'stalk', 3, 0, 16, 68, 1, [144, 220]],
    ['cap', 'stalk', 0, -1, -34, 94, 3],
    ['fang', 'cap', 2, -4, 1, 72, 4],
  ],
  run: [
    springboard(14),
    hinge('stalk', [0, 0], [0.34, -0.08], [0.68, 0.1], [0.89, 0], [1, 0]),
    heave('cap', [0, 6], [0.14, 8, SNAP], [0.56, -4, HEAVE], [0.96, 7], [1, 6]),
    hinge('cap', [0, -0.09], [0.39, 0.12], [0.8, -0.14], [1, -0.09]),
    hinge('leaves', [0, 0.04], [0.37, 0.32], [0.69, -0.37], [1, 0.04]),
    heave('fang', [0, 3], [0.21, -4], [0.74, 0], [1, 3]),
  ],
  near: [
    across('fang', [0, 2], [0.38, -5], [0.67, 2], [1, -7]),
    hinge('fang', [0, 0], [0.59, 0.19], [1, -0.21]),
    across('cap', [0, 2], [0.54, 4, SNAP], [1, -6]),
  ],
};

const intestines: PlayerPlan = {
  id: 'intestines',
  facing: -1,
  contact: ['jab', 23, -24],
  cycle: { stride: 105 },
  joints: [
    ['brain', 'root', 0, 0, -6, 81, 2],
    ['delight', 'brain', 1, -5, -1, 68, 4],
    ['jab', 'brain', 2, -29, 14, -48, 3, [54, 221], -0.49],
    ['hook', 'brain', 2, 24, 9, 49, 3, [54, 221], 0.36],
    ['shoe', 'root', 3, -8, 14, -38, 1, [172, 34]],
    ['boot', 'root', 3, 7, 14, -38, 0, [172, 34], 0, FAR_LIMB],
  ],
  run: [
    ...strut(8, 0.43, 12),
    heave('brain', [0, 0], [0.22, -4], [0.46, 1], [0.75, -3], [1, 0]),
    hinge('delight', [0, 0.12], [0.43, -0.16], [0.76, 0.11], [1, 0.12]),
    hinge('jab', [0, -0.33], [0.44, 0.47], [0.72, -0.48], [1, -0.33]),
    hinge('hook', [0, -0.34], [0.43, 0.51], [0.76, -0.42], [1, -0.34]),
  ],
  near: [
    across('jab', [0, 3], [0.57, 4, SNAP], [0.7, -7], [1, 0]),
    hinge('jab', [0, 0], [0.41, 0.29, HEAVE], [0.69, -0.29], [1, 0]),
    across('delight', [0, 3], [0.51, -5], [1, -3]),
  ],
};

/** A bone between the tusks, a poisonous grin and a naked brain spoiling for a fight. */
export const LOIN = { hamlet, truffle, intestines };
