import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const bass: PlayerPlan = {
  id: 'bass',
  facing: -1,
  contact: ['heart', -29, 8],
  cycle: { stride: 133 },
  joints: [
    ['heart', 'root', 0, 0, 0, 100, 1],
    ['brow', 'heart', 1, -4, -13, 57, 3],
    ['mouth', 'heart', 2, -5, 2, 33, 2, [144, 87]],
    ['hand', 'heart', 3, -24, 14, 50, 0, [250, 164]],
    ['wave', 'heart', 3, 19, 17, -46, 0, [250, 164], 0, FAR_LIMB],
  ],
  run: [
    springboard(11),
    hinge('heart', [0, 0], [0.3, -0.22], [0.68, 0.17], [1, 0]),
    hinge('hand', [0, -0.28], [0.31, 0.75], [0.59, 1.1], [1, -0.28]),
    hinge('wave', [0, -0.72], [0.33, 0.47], [0.76, -0.27], [1, -0.72]),
    hinge('mouth', [0, -0.17], [0.5, 0.21], [1, -0.17]),
    heave('mouth', [0, -4], [0.24, -5, SNAP], [0.47, 4], [0.85, -2], [1, -4]),
    heave('brow', [0, 4], [0.43, -4], [0.62, -3], [1, 4]),
  ],
  near: [
    across('mouth', [0, 0], [0.42, 3, HEAVE], [0.7, -8], [1, -5]),
    hinge('hand', [0, 0], [0.46, -0.16, OVERSHOOT], [1, 0.62]),
    hinge('brow', [0, 0], [0.64, -0.12], [1, 0.29]),
    hinge('wave', [0, 0], [1, -0.46]),
  ],
};

const lungs: PlayerPlan = {
  id: 'lungs',
  facing: -1,
  contact: ['coat', -31, 3],
  cycle: { stride: 71 },
  joints: [
    ['coat', 'root', 0, 0, -10, 86, 1],
    ['moustache', 'coat', 1, -5, -4, 67, 4],
    ['note', 'coat', 2, -5, 12, 32, 3],
    ['shoe', 'root', 3, -10, 23, -32, 0, [95, 57]],
    ['boot', 'root', 3, 12, 23, -32, 0, [95, 57], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.48, -3, 11, 4, -6),
    hinge('coat', [0, -0.04], [0.53, 0.09], [1, -0.04]),
    heave('coat', [0, -2], [0.21, 3], [0.52, -1], [0.76, 4], [1, -2]),
    hinge(
      'moustache',
      [0, -0.1],
      [0.28, 0.19],
      [0.48, 0.03],
      [0.77, -0.21],
      [1, -0.1],
    ),
    heave('moustache', [0, 4], [0.15, 4, SNAP], [0.39, -9], [0.65, -5], [1, 4]),
    heave('note', [0, -7], [0.32, 5], [0.73, 1], [1, -7]),
  ],
  near: [
    hinge('coat', [0, 0], [0.48, -0.14], [1, 0.15]),
    across('note', [0, 0], [0.32, 5, SNAP], [0.62, -6], [1, -5]),
    across('moustache', [0, 0], [0.45, 2], [1, -5]),
    heave('moustache', [0, 0], [0.82, -5], [1, -1]),
  ],
};

const kidney: PlayerPlan = {
  id: 'kidney',
  facing: -1,
  cycle: { stride: 105 },
  contact: ['bean', -26, 6],
  joints: [
    ['bean', 'root', 0, 3, 0, 100, 1],
    ['eyes', 'bean', 1, -8, -12, 53, 3],
    ['teeth', 'bean', 2, -10, 4, 34, 2, [152, 90]],
    ['thumb', 'bean', 3, 22, 6, -44, 4, [178, 157]],
  ],
  run: [
    springboard(19),
    hinge('bean', [0, -0.09], [0.25, 0.27], [0.74, -0.21], [1, -0.09]),
    heave('eyes', [0, 3], [0.3, -2], [0.5, -6], [1, 3]),
    hinge('eyes', [0, 0.12], [0.28, -0.22], [0.63, 0.26], [1, 0.12]),
    hinge('thumb', [0, -0.1], [0.54, 0.33], [1, -0.1]),
    heave('teeth', [0, -5], [0.26, 2], [0.59, -4], [0.76, 3], [1, -5]),
  ],
  near: [
    across('eyes', [0, 0], [0.33, 8, SNAP], [0.52, -6], [1, -7]),
    hinge('thumb', [0, 0], [0.54, 0.31, HEAVE], [0.87, 3.04], [1, 2.98]),
    across('thumb', [0, 0], [0.66, 5], [1, -2]),
    heave('thumb', [0, 0], [0.56, -6], [0.91, 10], [1, 8]),
    hinge('teeth', [0, 0], [0.86, 0.28], [1, 0.17]),
  ],
};

/** The bass reaches for his big note. The tenor's whiskers lift. The kidney votes with one thumb. */
export const BELTERS = { bass, lungs, kidney };
