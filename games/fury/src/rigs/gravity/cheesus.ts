import { FAR_LIMB, tread, springboard } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const wedge: PlayerPlan = {
  id: 'wedge',
  facing: -1,
  contact: ['swiss', -41, 13],
  cycle: { period: 0.48 },
  joints: [
    ['swiss', 'root', 0, 0, 7, 100, 1],
    ['wink', 'swiss', 1, -5, -1, 50, 2],
    ['tongue', 'swiss', 2, -11, 16, 48, 3, [249, 128], -0.32],
    ['mouse', 'swiss', 3, 23, -18, 39, 0, [161, 201]],
  ],
  run: [
    springboard(15),
    hinge('swiss', [0, 0], [0.37, -0.18], [0.68, 0.22], [1, 0]),
    across('wink', [0, 0], [0.54, 6], [1, 0]),
    heave('wink', [0, 4], [0.52, -5], [1, 4]),
    hinge('tongue', [0, 0.2], [0.33, -0.14], [0.68, 0.29], [1, 0.2]),
    heave('tongue', [0, 1], [0.19, -4], [0.6, 2], [1, 1]),
    heave('mouse', [0, 3], [0.17, 5], [0.53, -8], [1, 3]),
    hinge('mouse', [0, -0.18], [0.48, 0.29], [0.73, 0.1], [1, -0.18]),
  ],
  near: [
    heave('mouse', [0, 11], [0.47, 2, SNAP], [0.75, -12], [1, -10]),
    hinge('mouse', [0, 0], [0.56, -0.32], [1, 0.32]),
    across('tongue', [0, 8], [0.8, -3], [1, -6]),
  ],
};

const cheddar: PlayerPlan = {
  id: 'cheddar',
  facing: -1,
  contact: ['cheese', -32, 7],
  muzzle: ['curse', -41, -6],
  cycle: { stride: 82 },
  joints: [
    ['cheese', 'root', 0, 0, 2, 80, 1],
    ['moon', 'cheese', 1, 1, -21, 74, 2, [145, 212], -0.1],
    ['curse', 'cheese', 2, -25, 9, 44, 3, [237, 171], -0.5],
    ['shoe', 'root', 3, -8, 22, 42, 0, [213, 89]],
    ['boot', 'root', 3, 16, 22, 42, 0, [213, 89], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.58, -4, 12, 5, -5),
    heave('root', [0, 0], [0.21, 4], [0.52, 0], [0.71, 4], [1, 0]),
    heave('cheese', [0, -2], [0.25, 1], [0.52, -2], [0.73, 1], [1, -2]),
    hinge('cheese', [0, -0.08], [0.49, 0.1], [1, -0.08]),
    hinge('moon', [0, 0.14], [0.46, -0.13], [0.84, 0.19], [1, 0.14]),
    hinge('curse', [0, -0.14], [0.48, 0.21], [1, -0.14]),
  ],
  near: [
    hinge('curse', [0, 0], [0.31, 0.51], [0.68, -0.28], [1, 0.13]),
    hinge('moon', [0, 0], [0.3, 0.1], [1, -0.19]),
    across('moon', [0, 0], [0.62, 5], [1, -4]),
  ],
  reaction: [
    hinge('cheese', [0, 0], [0.37, 0.16], [0.75, 0.02, HEAVE], [1, -0.16]),
    heave('cheese', [0, 0], [0.41, 2, SNAP], [0.77, -6], [1, -1]),
    hinge('moon', [0, 0], [0.48, 0.21], [0.76, -0.36], [1, 0.38]),
    across('curse', [0, 0], [0.29, 15, HEAVE], [0.7, -6], [1, -10]),
    heave('curse', [0, 0], [0.32, -10], [0.67, -16], [1, -23]),
    hinge('curse', [0, 0], [0.22, -0.16], [0.7, 0.28], [1, 0.39]),
  ],
};

const mutation: PlayerPlan = {
  id: 'mutation',
  facing: -1,
  contact: ['quack', -29, -5],
  cycle: { stride: 144 },
  joints: [
    ['brain', 'root', 0, 9, 2, 83, 2],
    ['ears', 'brain', 1, 4, -21, 61, 0, [58, 193]],
    ['quack', 'brain', 2, -26, -6, 61, 4, [178, 139]],
    ['heel', 'root', 3, 7, 6, 51, 3, [240, 80], -0.52],
    ['paw', 'root', 3, 15, 4, 51, 1, [240, 80], -0.52, FAR_LIMB],
  ],
  run: [
    springboard(10),
    hinge('brain', [0, -0.13], [0.54, 0.25], [0.89, -0.18], [1, -0.13]),
    hinge('quack', [0, 0.31], [0.33, -0.17], [0.73, 0.11], [1, 0.31]),
    heave('quack', [0, 2], [0.42, -8], [0.71, -5], [1, 2]),
    hinge(
      'ears',
      [0, 0.43],
      [0.24, -0.38],
      [0.51, 0.3],
      [0.86, -0.17],
      [1, 0.43],
    ),
    hinge(
      'heel',
      [0, 0.37],
      [0.24, -0.87],
      [0.41, -0.93],
      [0.77, 0.64],
      [1, 0.37],
    ),
    hinge(
      'paw',
      [0, -0.61],
      [0.32, 0.66],
      [0.55, 0.51],
      [0.79, -0.94],
      [1, -0.61],
    ),
    across('heel', [0, -6], [0.35, 12], [0.78, -10], [1, -6]),
    across('paw', [0, 6], [0.38, -7], [0.74, 7], [1, 6]),
  ],
  near: [
    hinge('ears', [0, 0], [0.55, 0.2, OVERSHOOT], [1, -0.63]),
    across('quack', [0, 0], [0.41, 9, SNAP], [0.74, -7], [1, -6]),
    hinge('quack', [0, 0], [0.48, 0.14], [1, -0.27]),
  ],
};

/** Swiss with a stowaway, the Jurassic cheese wizard and a duck with aftermarket legs. */
export const CHEESUS = { wedge, cheddar, mutation };
