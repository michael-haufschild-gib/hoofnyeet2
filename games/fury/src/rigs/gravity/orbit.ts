import { FAR_LIMB } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const cartonCow: PlayerPlan = {
  id: 'cartoncow',
  facing: -1,
  contact: ['milk', -22, 5],
  cycle: { period: 0.71 },
  joints: [
    ['carton', 'root', 0, 8, -19, 76, 2],
    ['milk', 'carton', 1, -25, -5, 61, 3],
    ['shoe', 'carton', 2, -12, 25, 41, 1, [197, 56]],
    ['foot', 'carton', 2, 15, 21, 39, 0, [197, 56], -0.69, FAR_LIMB],
    ['engine', 'carton', 3, 19, -8, 63, 1, [67, 119]],
  ],
  run: [
    heave('carton', [0, -12], [0.41, 4], [0.82, -17], [1, -12]),
    hinge('carton', [0, -0.11], [0.34, 0.25], [0.68, -0.26], [1, -0.11]),
    hinge('milk', [0, -0.11], [0.34, -0.38], [0.71, 0.39], [1, -0.11]),
    across('milk', [0, -2], [0.29, 3], [0.69, -4], [1, -2]),
    hinge('shoe', [0, -0.62], [0.44, 0.83], [0.82, -0.77], [1, -0.62]),
    hinge('foot', [0, 0.49], [0.52, -0.81], [1, 0.49]),
    hinge(
      'engine',
      [0, 0.27],
      [0.21, -0.34],
      [0.48, 0.14],
      [0.79, -0.4],
      [1, 0.27],
    ),
  ],
  near: [
    hinge('engine', [0, 0], [0.69, -0.64], [1, -0.37]),
    hinge('carton', [0, 0], [0.41, 0.25, HEAVE], [1, -0.26]),
    heave('milk', [0, 0], [0.42, -10], [1, 4]),
  ],
};

const skateCheese: PlayerPlan = {
  id: 'skatecheese',
  facing: -1,
  contact: ['wedge', -39, -16],
  cycle: { stride: 162 },
  joints: [
    ['deck', 'root', 1, 0, 30, 94, 2],
    ['nose', 'deck', 2, -26, 5, 25, 3],
    ['tail', 'deck', 2, 26, 5, 25, 3],
    ['wedge', 'deck', 0, 3, -8, 96, 1, [144, 218]],
    ['eyes', 'wedge', 3, -1, -26, 48, 4],
  ],
  run: [
    hinge('nose', [0, 0, 'linear'], [1, -4 * Math.PI]),
    hinge('tail', [0, -1, 'linear'], [1, -4 * Math.PI - 1]),
    hinge('wedge', [0, -0.1], [0.44, 0.15], [1, -0.1]),
    across('wedge', [0, 4], [0.52, -7], [1, 4]),
    hinge('eyes', [0, 0.14], [0.31, -0.15], [0.61, 0.11], [1, 0.14]),
    heave('eyes', [0, 0], [0.53, -3], [1, 0]),
  ],
  near: [
    heave('deck', [0, 0], [0.22, -5, SNAP], [0.59, -31], [0.94, 0], [1, 0]),
    hinge('deck', [0, 0], [0.43, 0.49], [0.71, -0.34], [0.94, 0], [1, 0]),
    hinge('wedge', [0, 0], [0.47, -0.25], [0.82, 0.17, OVERSHOOT], [1, -0.08]),
    heave('wedge', [0, 0], [0.28, 5], [0.66, 0], [0.93, 5], [1, 0]),
  ],
};

const tonguePlanet: PlayerPlan = {
  id: 'tongueplanet',
  facing: -1,
  contact: ['moon', 35, 3],
  cycle: { period: 0.62 },
  joints: [
    ['moon', 'root', 0, 0, 0, -88, 1],
    ['lick', 'root', 1, -8, 2, 52, 3, [165, 64]],
    ['lip', 'root', 2, 0, 13, 104, 2],
    ['alarm', 'root', 3, 23, -20, 39, 0, [62, 222]],
  ],
  run: [
    heave('root', [0, -15], [0.45, -29], [1, -15]),
    hinge('root', [0, 0.22], [0.46, -0.21], [1, 0.22]),
    hinge('lick', [0, 0.19], [0.33, -0.38], [0.78, 0.39], [1, 0.19]),
    heave('lick', [0, -2], [0.34, 4], [0.62, 0], [0.83, 6], [1, -2]),
    hinge('lip', [0, 0.24], [0.51, -0.32], [1, 0.24]),
    hinge(
      'alarm',
      [0, -0.28],
      [0.21, 0.17],
      [0.55, -0.48],
      [0.89, 0.31],
      [1, -0.28],
    ),
  ],
  near: [
    across('alarm', [0, -13], [0.55, -8, SNAP], [0.69, 6], [1, 3]),
    across('lick', [0, 4], [0.53, 5, SNAP], [0.72, -19], [1, -14]),
    hinge('lick', [0, 0], [0.48, -0.42, OVERSHOOT], [1, 0.82]),
    hinge('root', [0, 0], [0.54, -0.21], [1, 0.14]),
  ],
};

/** Lost dairy cargo, an ollie on a wedge and a literal taste of outer space. */
export const ORBIT = { cartonCow, skateCheese, tonguePlanet };
