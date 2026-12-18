import { across, heave, hinge } from '../joints';
import { FAR_LIMB, tread } from '../players/steps';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const flamingo: PlayerPlan = {
  id: 'flamingo',
  facing: -1,
  contact: ['knot', -20, -29],
  cycle: { stride: 153 },
  joints: [
    ['pink', 'root', 0, 11, -5, 68, 2],
    ['knot', 'pink', 1, -19, -6, 64, 4, [182, 207]],
    ['plume', 'pink', 3, 8, 5, 55, 3, [68, 207]],
    ['stilt', 'root', 2, 4, 0, 54, 1, [192, 31]],
    ['rake', 'root', 2, 16, 0, 54, 0, [192, 31], 0, FAR_LIMB],
  ],
  run: [
    ...tread('stilt', 'rake', -0.65, -7, 15, 1, -2),
    heave('pink', [0, 0], [0.22, -6], [0.5, 2], [0.72, -7], [1, 0]),
    hinge(
      'knot',
      [0, 0.19],
      [0.26, -0.18],
      [0.53, 0.16],
      [0.79, -0.13],
      [1, 0.19],
    ),
    hinge('plume', [0, -0.46], [0.31, 0.58], [0.66, -0.51], [1, -0.46]),
  ],
  near: [
    across('knot', [0, 0], [0.43, 3, HEAVE], [0.67, -8], [1, -6]),
    hinge('knot', [0, 0], [0.5, 0.07], [0.76, -0.41], [1, -0.22]),
    hinge('plume', [0, 0], [0.57, -0.21], [1, 0.47]),
  ],
};

const peacock: PlayerPlan = {
  id: 'peacock',
  facing: -1,
  contact: ['scream', -27, -26],
  cycle: { stride: 126 },
  joints: [
    ['bow', 'root', 0, 3, -6, 66, 4],
    ['scream', 'bow', 1, -15, -8, 56, 3, [225, 236]],
    ['iris', 'bow', 2, 17, 11, 62, 3, [66, 235], 0.17],
    ['wink', 'bow', 2, 17, 9, 64, 2, [66, 235], -0.39, 0xcdd9ffff],
    ['glance', 'bow', 2, 17, 13, 61, 1, [66, 235], 0.77, 0xe9bdefff],
    ['stilt', 'root', 3, -4, 11, 42, 0, [184, 39]],
    ['rake', 'root', 3, 13, 11, 42, -1, [184, 39], 0, FAR_LIMB],
  ],
  run: [
    ...tread('stilt', 'rake', -0.53, -7, 10, 3, 0),
    heave('bow', [0, 1], [0.25, -4], [0.5, 1], [0.79, -4], [1, 1]),
    hinge('scream', [0, 0.09], [0.3, -0.26], [0.76, 0.14], [1, 0.09]),
    hinge('iris', [0, 0.17], [0.54, -0.12], [1, 0.17]),
    hinge('wink', [0, 0.23], [0.43, -0.28], [1, 0.23]),
    hinge('glance', [0, -0.12], [0.63, 0.16], [1, -0.12]),
  ],
  near: [
    hinge('scream', [0, 0], [0.58, 0.16, OVERSHOOT], [1, -0.37]),
    hinge('wink', [0, 0.22], [0.44, 0.19, SNAP], [0.77, -0.42], [1, -0.3]),
    hinge('glance', [0, -0.19], [0.57, -0.17, SNAP], [0.8, 0.35], [1, 0.29]),
  ],
};

const plucked: PlayerPlan = {
  id: 'plucked',
  facing: -1,
  contact: ['shriek', -4, -32],
  cycle: { stride: 87 },
  joints: [
    ['naked', 'root', 0, 4, -4, 65, 2],
    ['shriek', 'naked', 1, -11, -12, 63, 4, [156, 244]],
    ['quill', 'naked', 2, -3, -4, 57, 3, [61, 87]],
    ['stilt', 'root', 3, -6, 11, 41, 1, [201, 37]],
    ['rake', 'root', 3, 11, 11, 41, 0, [201, 37], 0, FAR_LIMB],
  ],
  run: [
    ...tread('stilt', 'rake', -0.52, -4, 10, 3, 0),
    hinge('naked', [0, 0.08], [0.43, -0.06], [1, 0.08]),
    heave('naked', [0, 1], [0.27, -4], [0.48, 2], [0.77, -3], [1, 1]),
    hinge(
      'shriek',
      [0, 0.08],
      [0.21, -0.32],
      [0.49, 0.04],
      [0.78, -0.37],
      [1, 0.08],
    ),
    hinge(
      'quill',
      [0, -0.43],
      [0.24, 0.21],
      [0.53, -0.37],
      [0.81, 0.33],
      [1, -0.43],
    ),
  ],
  near: [
    across('shriek', [0, 0], [0.54, -3], [1, -5]),
    hinge('shriek', [0, 0], [0.43, -0.29], [1, -0.17]),
    hinge('quill', [0, 0.18], [0.44, 0.4, SNAP], [1, -0.59]),
  ],
};

/** Knotted neck, fan of staring eyes and one last desperate feather. */
export const OSTRICH = { flamingo, peacock, plucked };
