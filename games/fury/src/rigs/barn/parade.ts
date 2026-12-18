import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { FAR_LIMB, tread } from '../players/steps';

const costume: PlayerPlan = {
  id: 'costume',
  facing: 1,
  cycle: { stride: 103 },
  contact: ['sack', 32, 7],
  joints: [
    ['sack', 'root', 0, -4, -3, 89, 1],
    ['mask', 'sack', 1, 29, -8, 65, 2, [101, 234]],
    ['tail', 'sack', 3, -32, -6, 47, 0, [235, 52]],
    ['hind', 'root', 2, -27, 13, 42, 0, [114, 44]],
    ['far', 'root', 2, -20, 13, 42, -1, [114, 44], 0, FAR_LIMB],
    ['toe', 'root', 2, 12, 13, 42, 0, [114, 44]],
    ['heel', 'root', 2, 20, 13, 42, -1, [114, 44], 0, FAR_LIMB],
  ],
  run: [
    ...tread('hind', 'far', 0.58, 3, 8, 5, -2),
    ...tread('heel', 'toe', 0.65, 4, 16, 5, -2),
    heave('sack', [0, -3], [0.16, 2], [0.45, -2], [0.72, 3], [1, -3]),
    hinge('sack', [0, 0.09], [0.3, -0.13], [0.65, 0.11], [1, 0.09]),
    hinge(
      'mask',
      [0, -0.14],
      [0.31, 0.28],
      [0.53, -0.1],
      [0.82, 0.18],
      [1, -0.14],
    ),
    hinge('tail', [0, 0.69], [0.45, 0.15], [0.76, 0.93], [1, 0.69]),
  ],
  near: [
    hinge('mask', [0, 0], [0.34, -0.21], [0.57, 0.43], [0.88, 0.2], [1, 0.07]),
    across('mask', [0, 1], [0.5, -3], [1, -5]),
    hinge('tail', [0, 0], [0.55, 0.19], [1, 0.39]),
  ],
};

const fireWagon: PlayerPlan = {
  id: 'firewagon',
  facing: 1,
  cycle: { stride: 145 },
  contact: ['pump', 41, 14],
  joints: [
    ['pump', 'root', 0, -2, 11, 112, 2],
    ['chicken', 'pump', 1, 12, -11, 59, 1, [106, 240]],
    ['ladder', 'pump', 3, -30, -25, 72, 0, [103, 144], -0.24],
    ['rear', 'root', 2, -36, 33, 30, 4],
    ['front', 'root', 2, 10, 33, 30, 4],
  ],
  run: [
    hinge('front', [0, 0, 'linear'], [1, Math.PI * 2]),
    hinge('rear', [0, 0, 'linear'], [1, Math.PI * 2]),
    hinge('pump', [0, -0.04], [0.33, 0.05], [0.7, -0.01], [1, -0.04]),
    heave('pump', [0, 1], [0.19, -2], [0.43, 1], [0.86, -2], [1, 1]),
    hinge('chicken', [0, -0.1], [0.4, 0.13], [0.88, -0.13], [1, -0.1]),
    hinge('ladder', [0, 0], [0.16, -0.16], [0.67, 0.19], [1, 0]),
  ],
  near: [
    hinge('pump', [0, 0], [0.47, 0.06], [0.92, -0.13], [1, -0.09]),
    hinge('ladder', [0, 0], [0.38, 0.07, OVERSHOOT], [0.72, -0.9], [1, -0.79]),
    heave('chicken', [0, 3], [0.37, 4, SNAP], [0.78, -11], [1, -8]),
    hinge('chicken', [0, 0], [0.36, -0.14], [0.72, 0.23], [1, 0.25]),
  ],
};

const groom: PlayerPlan = {
  id: 'groom',
  facing: 1,
  cycle: { stride: 133 },
  contact: ['diamond', 23, -5],
  joints: [
    ['tails', 'root', 0, -12, 2, 57, 1],
    ['head', 'tails', 1, 14, -14, 55, 2, [150, 227]],
    ['diamond', 'tails', 3, 12, 8, 53, 3, [65, 164], 0.1],
    ['knee', 'tails', 2, 0, 10, 43, 0, [49, 103]],
    ['leg', 'tails', 2, 13, 10, 45, -1, [49, 103], 0, FAR_LIMB],
  ],
  run: [
    heave(
      'tails',
      [0, 5],
      [0.14, 7, SNAP],
      [0.48, -23, HEAVE],
      [0.93, 6],
      [1, 5],
    ),
    hinge(
      'tails',
      [0, 0.01],
      [0.17, -0.11],
      [0.34, -0.09],
      [0.71, 0.18],
      [1, 0.01],
    ),
    hinge('head', [0, 0.11], [0.37, -0.22], [0.76, 0.07], [1, 0.11]),
    hinge(
      'diamond',
      [0, 0.19],
      [0.17, 0.21],
      [0.47, -0.15],
      [0.69, 0.02],
      [1, 0.19],
    ),
    hinge(
      'knee',
      [0, 0.11],
      [0.14, 0.19],
      [0.42, 1.29],
      [0.76, 0.66],
      [1, 0.11],
    ),
    hinge('leg', [0, 0], [0.19, 0.17], [0.55, -0.21], [0.82, -0.25], [1, 0]),
  ],
  near: [
    hinge('head', [0, 0], [0.4, -0.17, SNAP], [0.73, 0.24], [1, 0.14]),
    hinge(
      'diamond',
      [0, 0.21],
      [0.43, 0.31, OVERSHOOT],
      [0.74, -0.25],
      [1, -0.12],
    ),
    across('diamond', [0, -6], [0.36, -5], [0.82, 5], [1, 4]),
    across('head', [0, 0], [0.57, -2], [1, -4]),
  ],
};

/** A pantomime gallop, a fireman working the ladder and a frog asking for a hoof in marriage. */
export const PARADE = { costume, fireWagon, groom };
