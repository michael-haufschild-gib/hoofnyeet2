import { FAR_LIMB, tread } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const banshee: PlayerPlan = {
  id: 'banshee',
  facing: -1,
  cycle: { period: 0.46 },
  contact: ['curl', 26, 5],
  joints: [
    ['curl', 'root', 0, 4, 1, -74, 1],
    ['snarl', 'curl', 1, 15, -17, -63, 3, [176, 222]],
    ['horns', 'curl', 2, 6, -12, 57, 0, [258, 218]],
    ['mic', 'curl', 3, 19, 0, -41, 4, [151, 260], 0.48],
  ],
  run: [
    heave('curl', [0, -5], [0.49, 4], [1, -5]),
    hinge('curl', [0, 0.09], [0.39, -0.11], [0.78, 0.15], [1, 0.09]),
    hinge(
      'snarl',
      [0, 0.22],
      [0.28, -0.37],
      [0.51, 0.16],
      [0.78, -0.19],
      [1, 0.22],
    ),
    heave('snarl', [0, -3], [0.3, 5], [0.72, -2], [1, -3]),
    hinge(
      'mic',
      [0, 0.26],
      [0.23, -0.08],
      [0.62, 0.21],
      [0.86, -0.04],
      [1, 0.26],
    ),
    hinge('horns', [0, -0.09], [0.31, 0.32], [0.64, -0.16], [1, -0.09]),
  ],
  near: [
    hinge('horns', [0, 0], [0.29, -0.17, SNAP], [0.56, 0.48], [1, 0.12]),
    hinge('snarl', [0, 0], [0.37, 0.42, SNAP], [0.62, -0.32], [1, 0.28]),
    hinge('mic', [0, 0], [0.32, 0.51], [0.58, -0.12], [1, 0.74]),
    across('mic', [0, 0], [0.37, -4], [0.71, 4], [1, 2]),
    heave('curl', [0, 0], [0.44, -8], [1, 2]),
  ],
};

const auteur: PlayerPlan = {
  id: 'auteur',
  facing: -1,
  cycle: { stride: 104 },
  contact: ['cravat', -30, -30],
  joints: [
    ['cravat', 'root', 0, 0, 29, 70, 1, [152, 252]],
    ['spokes', 'root', 3, 0, 32, 32, 2],
    ['beret', 'cravat', 1, 1, -38, 57, 3, [147, 234]],
    ['megaphone', 'cravat', 2, 9, -24, 52, 4, [260, 189]],
  ],
  run: [
    hinge('spokes', [0, 0, 'linear'], [1, -Math.PI * 2]),
    hinge('cravat', [0, -0.14], [0.57, 0.1], [1, -0.14]),
    hinge('beret', [0, 0.13], [0.25, -0.13], [0.65, 0.13], [1, 0.13]),
    heave('beret', [0, -1], [0.33, 3], [0.71, -3], [1, -1]),
    hinge('megaphone', [0, -0.25], [0.4, 0.18], [0.81, 0.07], [1, -0.25]),
  ],
  near: [
    across('beret', [0, 0], [0.28, 4], [0.58, -7], [1, -3]),
    hinge('cravat', [0, 0], [0.26, 0.14], [0.73, -0.09], [1, -0.04]),
    across('megaphone', [0, 0], [0.27, 7, SNAP], [0.54, -13], [1, -7]),
    heave('megaphone', [0, 0], [0.24, 6], [0.54, -4], [1, -3]),
    hinge(
      'megaphone',
      [0, 0],
      [0.32, -0.41, OVERSHOOT],
      [0.64, 0.31],
      [1, 0.12],
    ),
  ],
};

const sneezer: PlayerPlan = {
  id: 'sneezer',
  facing: -1,
  cycle: { stride: 109 },
  contact: ['belly', -25, 10],
  joints: [
    ['belly', 'root', 0, 3, 3, 76, 1],
    ['huff', 'belly', 1, -4, -16, 80, 3, [151, 195]],
    ['hose', 'huff', 2, -6, -1, 60, 4, [203, 202], -0.71],
    ['foot', 'root', 3, -13, 19, 36, 0, [154, 43]],
    ['heel', 'root', 3, 20, 19, 36, -1, [154, 43], 0, FAR_LIMB],
  ],
  run: [
    ...tread('foot', 'heel', -0.27, -3, 9, 0.5, -1.5),
    heave('belly', [0, -2], [0.12, 2], [0.43, -3], [0.61, 2], [1, -2]),
    hinge('belly', [0, -0.05], [0.52, 0.07], [1, -0.05]),
    heave('huff', [0, 0], [0.25, 3], [0.51, -3], [0.74, 1], [1, 0]),
    hinge('huff', [0, 0.14], [0.32, -0.16], [0.82, 0.18], [1, 0.14]),
    hinge(
      'hose',
      [0, -0.2],
      [0.19, 0.29],
      [0.48, -0.21],
      [0.7, 0.19],
      [1, -0.2],
    ),
  ],
  near: [
    heave('huff', [0, 0], [0.44, -8, HEAVE], [0.62, 8], [1, 0]),
    hinge('huff', [0, 0], [0.48, 0.36, SNAP], [0.67, -0.51], [1, 0.12]),
    hinge(
      'hose',
      [0, 0],
      [0.2, 0.28],
      [0.44, -1.43, SNAP],
      [0.69, 0.39],
      [1, -0.47],
    ),
    across('huff', [0, 0], [0.43, 5], [0.63, -7], [1, -3]),
  ],
};

/** A punk singer sharing her mic, a director shouting from a unicycle and a wind-up sneeze. */
export const EARFUL = { banshee, auteur, sneezer };
