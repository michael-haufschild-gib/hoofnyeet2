import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const pallboar: PlayerPlan = {
  id: 'pallboar',
  facing: -1,
  cycle: { stride: 106 },
  contact: ['tails', -23, 5],
  muzzle: ['palm', 20, -31],
  joints: [
    ['tails', 'root', 0, 0, 5, 73, 2],
    ['snout', 'tails', 1, -4, -20, 58, 4],
    ['palm', 'root', 2, -20, -43, 59, 1, [144, 58]],
    ['brace', 'palm', 2, 40, -11, 69, 3, [144, 58]],
    ['shoe', 'root', 3, -8, 13, 49, 0, [228, 99], -0.87],
    ['boot', 'root', 3, 13, 13, 49, -1, [228, 99], -0.87, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.42, -4, 10, 3, -4),
    hinge('tails', [0, -0.11], [0.41, 0.13], [1, -0.11]),
    heave('tails', [0, -3], [0.18, 1], [0.48, -2], [0.74, 2], [1, -3]),
    hinge('snout', [0, 0.09], [0.44, -0.14], [0.81, 0.12], [1, 0.09]),
    heave('palm', [0, -3], [0.25, 3], [0.56, -4], [0.82, 2], [1, -3]),
    across('palm', [0, 1], [0.34, -2], [0.76, 3], [1, 1]),
    hinge('brace', [0, 0.12], [0.46, -0.1], [1, 0.12]),
  ],
  near: [
    across('snout', [0, 0], [0.35, 6, HEAVE], [0.6, -7], [1, -4]),
    hinge('snout', [0, 0], [0.44, 0.27, SNAP], [0.68, -0.14], [1, -0.09]),
    heave('palm', [0, 0], [0.54, 4, OVERSHOOT], [0.76, -4], [1, 1]),
    across('palm', [0, 0], [0.41, 2], [0.82, -4], [1, -2]),
  ],
};

const guardToast: PlayerPlan = {
  id: 'guardtoast',
  facing: -1,
  cycle: { stride: 115 },
  contact: ['uniform', -29, 7],
  muzzle: ['palm', 23, -34],
  joints: [
    ['uniform', 'root', 0, 0, -8, 85, 2],
    ['teeth', 'uniform', 1, -1, -6, 58, 4],
    ['palm', 'root', 2, -23, -43, 61, 1, [132, 74]],
    ['brace', 'palm', 2, 46, 0, -61, 3, [132, 74]],
    ['shoe', 'root', 3, -11, 11.5, 46, 1, [194, 53]],
    ['boot', 'root', 3, 15, 11.5, 46, 0, [194, 53], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.43, -4, 12, 1, -6),
    hinge('uniform', [0, 0.04], [0.49, -0.05], [1, 0.04]),
    heave('uniform', [0, -2], [0.17, 2], [0.51, -2], [0.7, 1], [1, -2]),
    hinge(
      'teeth',
      [0, -0.09],
      [0.29, 0.12],
      [0.63, -0.12],
      [0.82, 0.08],
      [1, -0.09],
    ),
    heave('palm', [0, -1], [0.21, 3], [0.53, -1], [0.73, 4], [1, -1]),
    hinge('palm', [0, -0.03], [0.47, 0.04], [1, -0.03]),
    hinge('brace', [0, 0.05], [0.47, -0.08], [1, 0.05]),
  ],
  near: [
    across('teeth', [0, -1], [0.36, 7, SNAP], [0.55, -6], [1, -3]),
    heave('teeth', [0, 0], [0.38, -6], [0.63, 5], [1, 2]),
    heave('palm', [0, 1], [0.33, -6, HEAVE], [0.55, 2], [1, -3]),
    hinge('teeth', [0, 0], [0.34, 0.12, SNAP], [0.54, -0.17], [1, -0.04]),
  ],
};

const ashBanger: PlayerPlan = {
  id: 'ashbanger',
  facing: -1,
  cycle: { stride: 88 },
  contact: ['links', -7, 18],
  muzzle: ['palm', 20, -35],
  joints: [
    ['links', 'root', 0, 0, -4, 85, 2, [144, 144], 0.87],
    ['howl', 'root', 1, -4, -10, 61, 4],
    ['palm', 'root', 2, -20, -41, 65, 1, [121, 67], -0.24],
    ['brace', 'palm', 2, 36, 7, -65, 3, [121, 67], 0.93],
    ['shoe', 'root', 3, -7, 12, 52, 1, [227, 103], -0.83],
    ['boot', 'root', 3, 12, 12, 52, 0, [227, 103], -0.83, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.42, -3, 9, 3, -4),
    hinge('links', [0, 0.19], [0.54, -0.14], [1, 0.19]),
    heave('links', [0, -1], [0.2, 3], [0.45, -2], [0.71, 2], [1, -1]),
    hinge('howl', [0, 0.13], [0.44, -0.21], [0.76, 0.18], [1, 0.13]),
    heave('howl', [0, -1], [0.27, 4], [0.53, -2], [0.72, 3], [1, -1]),
    heave('palm', [0, 1], [0.3, 5], [0.59, -4], [0.78, 3], [1, 1]),
    across('palm', [0, -3], [0.45, 3], [1, -3]),
    hinge('brace', [0, 0.09], [0.54, -0.04], [1, 0.09]),
  ],
  near: [
    across('howl', [0, 0], [0.35, 9, SNAP], [0.56, -5], [1, -2]),
    hinge('howl', [0, 0], [0.41, 0.25], [0.71, -0.23], [1, 0.09]),
    heave('palm', [0, 0], [0.32, -6, HEAVE], [0.59, 4], [1, -2]),
    hinge('links', [0, 0], [0.5, -0.13], [0.87, 0.14], [1, 0.06]),
  ],
};

/** The pallbearer braces for a knock, the guard checks his yolk and the sausage sees the flames. */
export const BEREAVED = { pallboar, guardToast, ashBanger };
