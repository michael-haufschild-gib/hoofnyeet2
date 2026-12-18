import { FAR_LIMB, tread } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const slug: PlayerPlan = {
  id: 'slug',
  facing: -1,
  cycle: { stride: 129 },
  contact: ['lips', -12, -9],
  joints: [
    ['banana', 'root', 0, -4, 13, 98, 1],
    ['lips', 'banana', 1, -10, -11, 72, 3, [117, 230]],
    ['suckers', 'banana', 2, 7, -9, 56, 2, [59, 159]],
    ['skin', 'banana', 3, 20, 6, 57, 0, [60, 166]],
  ],
  run: [
    across('banana', [0, 4], [0.36, 7, SNAP], [0.68, -8], [1, 4]),
    heave('banana', [0, 1], [0.31, 1.8], [0.7, 2.4], [1, 1]),
    hinge('banana', [0, 0], [0.28, 0.08], [0.68, -0.14], [1, 0]),
    across('lips', [0, 0], [0.3, 8, HEAVE], [0.56, -11], [1, 0]),
    hinge('lips', [0, -0.11], [0.31, 0.22], [0.6, -0.31], [1, -0.11]),
    hinge('suckers', [0, -0.22], [0.45, -0.64], [0.74, 0.28], [1, -0.22]),
    hinge('skin', [0, 0.08], [0.29, -0.2], [0.57, 0.19], [1, 0.08]),
  ],
  near: [
    hinge('lips', [0, 0], [0.57, 0.16, SNAP], [1, -0.25]),
    heave('lips', [0, 1], [0.52, 6, OVERSHOOT], [0.82, -5], [1, -4]),
    hinge('suckers', [0, 0], [0.72, -0.24], [1, 0.24]),
  ],
};

const pilot: PlayerPlan = {
  id: 'pilot',
  facing: -1,
  cycle: { stride: 114 },
  contact: ['shriek', -19, -12],
  joints: [
    ['scarf', 'root', 0, 11, 1, 79, 2],
    ['shriek', 'scarf', 1, -17, -13, 54, 4, [145, 208]],
    ['signal', 'scarf', 2, -26, -4, -44, 0, [26, 184], -0.7, FAR_LIMB],
    ['flail', 'scarf', 2, 0, -5, 56, 3, [26, 184]],
    ['heel', 'root', 3, -11, 10, 44, 1, [191, 47]],
    ['toe', 'root', 3, 1, 10, 44, 0, [191, 47], 0, FAR_LIMB],
  ],
  run: [
    ...tread('heel', 'toe', -0.67, -6, 15, 8, 2),
    heave('scarf', [0, -3], [0.22, 2], [0.51, -4], [0.77, 1], [1, -3]),
    hinge('scarf', [0, -0.08], [0.53, 0.11], [1, -0.08]),
    hinge('shriek', [0, 0.16], [0.34, -0.08], [0.67, 0.3], [1, 0.16]),
    heave('shriek', [0, -2], [0.35, 3], [0.65, -4], [1, -2]),
    hinge('signal', [0, 1.37], [0.5, -0.17], [1, 1.37]),
    hinge('flail', [0, -0.62], [0.46, 1.08], [0.82, -0.3], [1, -0.62]),
  ],
  near: [
    hinge('shriek', [0, 0], [0.42, -0.14, SNAP], [1, 0.27]),
    hinge('signal', [0, 0], [0.57, -0.36], [1, 0.12]),
    hinge('flail', [0, 0], [0.58, 0.28], [1, -0.37]),
  ],
};

const saturn: PlayerPlan = {
  id: 'saturn',
  facing: -1,
  cycle: { period: 1.08 },
  contact: ['drool', -51, 8],
  joints: [
    ['brain', 'root', 0, 0, -1, 86, 1],
    ['dread', 'brain', 1, -8, -4, 55, 2],
    ['orbit', 'root', 2, 0, 0, 115, 0, [186, 152], 0.88],
    ['drool', 'root', 3, 0, 0, 122, 3, [144, 86]],
  ],
  run: [
    heave('root', [0, -15], [0.41, -25], [0.78, -9], [1, -15]),
    hinge('root', [0, -0.28], [0.47, 0.34], [1, -0.28]),
    hinge('brain', [0, 0.12], [0.58, -0.51], [1, 0.12]),
    across('dread', [0, 1], [0.16, 6], [0.26, -3], [0.7, -4], [1, 1]),
    heave('dread', [0, -4], [0.37, 0], [0.8, -9], [1, -4]),
    hinge('dread', [0, -0.1], [0.55, 0.2], [1, -0.1]),
  ],
  near: [
    hinge('root', [0, 0], [0.44, 0.31], [0.79, -0.19], [1, -0.15]),
    heave('dread', [0, 0], [0.63, 4, SNAP], [0.79, -9], [1, -7]),
    heave('root', [0, 0], [0.61, -5], [1, 2]),
  ],
};

/** A banana sledge, its long-dead pilot and a planet looking for the exit. */
export const PROBE = { slug, pilot, saturn };
