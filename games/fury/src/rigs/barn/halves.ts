import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { FAR_LIMB, tread } from '../players/steps';

const hindMan: PlayerPlan = {
  id: 'hindman',
  facing: 1,
  cycle: { stride: 95 },
  contact: ['cap', 15, 0],
  joints: [
    ['pants', 'root', 0, -14, -5, 91, 1],
    ['cap', 'pants', 1, 29, -5, 58, 2, [130, 206]],
    ['swing', 'pants', 3, 17, -4, 43, 4, [46, 124], 0.7],
    ['fist', 'pants', 3, 29, -4, 42, 0, [46, 124], 0.3, FAR_LIMB],
    ['heel', 'root', 2, -9, 11, 44, 0, [109, 43]],
    ['toe', 'root', 2, 5, 11, 44, -1, [109, 43], 0, FAR_LIMB],
  ],
  run: [
    ...tread('heel', 'toe', 0.56, 2, 12, 3, -3),
    heave('pants', [0, -3], [0.12, 2], [0.42, -5], [0.61, 2], [1, -3]),
    hinge('pants', [0, -0.11], [0.5, 0.11], [1, -0.11]),
    hinge('swing', [0, 1.74], [0.12, 1.88], [0.54, -0.22], [1, 1.74]),
    hinge('fist', [0, -0.16], [0.52, 1.65], [0.65, 1.61], [1, -0.16]),
    hinge('cap', [0, 0.1], [0.22, -0.16], [0.62, 0.18], [1, 0.1]),
  ],
  near: [
    hinge('cap', [0, 0], [0.44, -0.12, HEAVE], [0.7, 0.26], [1, 0.17]),
    across('cap', [0, 0], [0.43, -4, OVERSHOOT], [0.67, 3], [1, 5]),
    hinge('swing', [0, 0], [0.49, 0], [0.81, -0.36], [1, -0.54]),
  ],
};

const foreMan: PlayerPlan = {
  id: 'foreman',
  facing: -1,
  cycle: { stride: 83 },
  contact: ['prop', -19, 13],
  joints: [
    ['breeches', 'root', 0, 7, -3, 58, 1],
    ['actor', 'breeches', 1, -4, -14, 51, 2, [177, 228], -0.12],
    ['prop', 'breeches', 3, -26, 11, 55, 3, [196, 172]],
    ['shoe', 'root', 2, 14, 12, -43, 0, [129, 43]],
    ['boot', 'root', 2, -1, 12, -43, -1, [129, 43], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.54, -3, 10, 2, -1),
    heave('breeches', [0, -2], [0.17, 3], [0.42, -3], [0.66, 2], [1, -2]),
    hinge('breeches', [0, -0.15], [0.42, 0.08], [1, -0.15]),
    hinge(
      'prop',
      [0, -0.18],
      [0.17, 0.27],
      [0.49, -0.07],
      [0.8, 0.18],
      [1, -0.18],
    ),
    heave('prop', [0, 0], [0.32, 4], [0.61, -4], [1, 0]),
    hinge('actor', [0, 0.15], [0.35, -0.05], [0.65, 0.19], [1, 0.15]),
  ],
  near: [
    hinge('actor', [0, 0], [0.43, -0.12, SNAP], [0.65, 0.19], [1, 0.11]),
    across('prop', [0, 1], [0.58, 3], [1, -3]),
    heave('prop', [0, 3], [0.48, 7, OVERSHOOT], [0.79, -5], [1, -1]),
    hinge('prop', [0, 0], [0.49, -0.17, OVERSHOOT], [0.77, 0.25], [1, 0.04]),
  ],
};

const palePig: PlayerPlan = {
  id: 'palepig',
  facing: 1,
  cycle: { stride: 83 },
  contact: ['ribs', 25, 12],
  joints: [
    ['ribs', 'root', 0, -7, -5, 65, 1],
    ['head', 'ribs', 1, 23, -9, 62, 3, [108, 155]],
    ['back', 'root', 2, -20, 7, 49, 0, [102, 44]],
    ['hock', 'root', 2, -15, 7, 49, -1, [102, 44], 0, FAR_LIMB],
    ['elbow', 'root', 3, 9, 9, 45, 0, [150, 36]],
    ['shin', 'root', 3, 14, 9, 45, -1, [150, 36], 0, FAR_LIMB],
  ],
  run: [
    ...tread('back', 'hock', 0.45, 2, 11, 4, 1),
    ...tread('shin', 'elbow', 0.45, 3, 7, 3, 2),
    heave('ribs', [0, 0], [0.15, 3], [0.43, -3], [0.69, 4], [1, 0]),
    hinge(
      'ribs',
      [0, -0.04],
      [0.21, -0.1],
      [0.5, 0.09],
      [0.81, 0.1],
      [1, -0.04],
    ),
    hinge('head', [0, 0.17], [0.31, -0.07], [0.58, 0.04], [1, 0.17]),
    heave('head', [0, 3], [0.27, -1], [0.81, 6], [1, 3]),
  ],
  near: [
    hinge('head', [0, 0], [0.25, 0.17], [0.62, -0.28], [1, 0.14]),
    heave('ribs', [0, 0], [0.42, -1], [0.75, 5], [1, 6]),
    across('head', [0, 0], [0.47, -2], [0.62, 4], [1, 2]),
  ],
};

/** The hind half sees red, the front half hides behind a head, the pig gives up. */
export const HALVES = { hindMan, foreMan, palePig };
