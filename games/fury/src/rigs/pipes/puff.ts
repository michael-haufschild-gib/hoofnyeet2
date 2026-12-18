import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const gloveYeti: PlayerPlan = {
  id: 'gloveyeti',
  facing: -1,
  cycle: { stride: 88 },
  contact: ['cheeks', -21, 3],
  crown: ['glove', -1, -42],
  joints: [
    ['glove', 'root', 0, 4, -7, 85, 2],
    ['cheeks', 'glove', 1, -16, -2, 57, 4],
    ['finger', 'glove', 2, -22, 16, 53, 3, [240, 175]],
    ['boot', 'root', 3, -8, 18, 39, 1, [203, 56]],
    ['heel', 'root', 3, 14, 18, 39, 0, [203, 56], 0, FAR_LIMB],
  ],
  run: [
    ...tread('boot', 'heel', -0.48, -4, 9, 2, -1),
    hinge('glove', [0, -0.13], [0.42, 0.13], [0.72, -0.19], [1, -0.13]),
    heave('glove', [0, -2], [0.24, 2], [0.49, -3], [0.8, 2], [1, -2]),
    hinge('cheeks', [0, -0.15], [0.55, 0.18], [1, -0.15]),
    hinge('finger', [0, -0.54], [0.44, 0.47], [0.81, -0.34], [1, -0.54]),
  ],
  near: [
    across('finger', [0, 3], [0.58, -5], [1, -7]),
    hinge('finger', [0, 0], [0.62, 0.23], [1, -0.12]),
    heave('cheeks', [0, 0], [0.61, 5], [1, -3]),
  ],
  reaction: [
    hinge('glove', [0, 0], [0.53, 0.19, SNAP], [0.82, -0.11], [1, -0.08]),
    across('cheeks', [0, 0], [0.56, 10, SNAP], [0.86, -12], [1, -9]),
    heave('cheeks', [0, 0], [0.56, -7], [0.89, 3], [1, 1]),
    hinge('finger', [0, 0], [0.47, 0.28, HEAVE], [0.87, -0.26], [1, 0.11]),
  ],
};

const ballcock: PlayerPlan = {
  id: 'ballcock',
  facing: -1,
  cycle: { stride: 144 },
  contact: ['lips', -24, 5],
  crown: ['hat', -4, -31],
  joints: [
    ['tank', 'root', 0, -6, 13, 81, 2],
    ['lips', 'tank', 1, -8, -6, 65, 3],
    ['hat', 'tank', 2, -3, -28, 68, 4, [150, 190]],
    ['pump', 'tank', 3, 10, 0, 56, 1, [34, 139]],
    ['fold', 'pump', 3, 16, 0, 50, 0, [34, 139]],
  ],
  run: [
    springboard(9),
    hinge('tank', [0, -0.01], [0.39, 0.19], [0.77, -0.17], [1, -0.01]),
    hinge('hat', [0, 0.11], [0.29, -0.21], [0.57, 0.34], [1, 0.11]),
    heave('hat', [0, 1], [0.48, -5], [0.74, 4], [1, 1]),
    hinge('pump', [0, -0.17], [0.46, 0.1], [0.75, -0.04], [1, -0.17]),
    across('fold', [0, 5], [0.53, -6], [1, 5]),
  ],
  near: [
    hinge('lips', [0, 0], [0.52, 0.19], [1, -0.13]),
    across('hat', [0, 3], [0.44, 7], [1, -6]),
    hinge('pump', [0, 0], [0.61, -0.21], [1, -0.02]),
  ],
  reaction: [
    across('fold', [0, 0], [0.54, 19, SNAP], [0.84, -16], [1, -12]),
    across('pump', [0, 0], [0.57, 5, HEAVE], [0.83, -9], [1, -6]),
    across('lips', [0, 0], [0.52, 3, SNAP], [0.82, -12], [1, -8]),
    hinge('hat', [0, 0], [0.61, -0.29], [0.87, 0.32], [1, 0.16]),
    heave('hat', [0, 0], [0.57, 3], [0.81, -4], [1, -2]),
  ],
};

const tenor: PlayerPlan = {
  id: 'tenor',
  facing: -1,
  cycle: { stride: 121 },
  contact: ['face', -15, 4],
  crown: ['face', 2, -35],
  joints: [
    ['tux', 'root', 1, 2, 24, 81, 3],
    ['lung', 'tux', 0, -12, -32, 68, 2],
    ['lobe', 'tux', 0, 11, -31, -69, 1],
    ['face', 'lung', 2, 2, -3, 55, 4],
    ['note', 'face', 3, -13, 12, 38, 5, [210, 95], -0.22],
  ],
  run: [
    springboard(7),
    hinge('tux', [0, -0.04], [0.42, 0.17], [0.79, -0.14], [1, -0.04]),
    hinge('lung', [0, 0.11], [0.51, -0.17], [1, 0.11]),
    hinge('lobe', [0, -0.12], [0.36, 0.22], [0.71, -0.16], [1, -0.12]),
    hinge('face', [0, 0.19], [0.29, -0.21], [0.74, 0.07], [1, 0.19]),
    hinge('note', [0, 0.13], [0.37, 0.62], [0.76, -0.24], [1, 0.13]),
  ],
  near: [
    across('face', [0, 1], [0.53, 8, OVERSHOOT], [1, -4]),
    heave('face', [0, -2], [0.61, 4], [1, -2]),
    hinge('note', [0, 0], [0.52, 0.38], [1, -0.12]),
  ],
  reaction: [
    across('lung', [0, 0], [0.55, -8, HEAVE], [0.81, 8], [1, 3]),
    across('lobe', [0, 0], [0.56, 9, HEAVE], [0.86, -9], [1, -5]),
    across('face', [0, 0], [0.56, 7, SNAP], [0.83, -17], [1, -14]),
    heave('lobe', [0, 0], [0.61, -4], [0.86, 5], [1, 3]),
    hinge('note', [0, 0], [0.56, -0.29, SNAP], [0.89, 0.91], [1, 0.79]),
  ],
};

/** One glove points the way, a pirate folds his concertina and a tenor squeezes out a blue note. */
export const PUFF = { gloveYeti, ballcock, tenor };
