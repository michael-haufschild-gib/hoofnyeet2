import { FAR_LIMB, tread } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, SNAP } from '../pony-keys';

const dachshund: PlayerPlan = {
  id: 'dachshund',
  facing: -1,
  cycle: { stride: 134 },
  contact: ['sausage', -34, 1],
  joints: [
    ['sausage', 'root', 0, 2, 9, 85, 2],
    ['pooch', 'sausage', 1, -26, -5, 67, 3, [155, 219]],
    ['tail', 'sausage', 3, 32, -2, 43, 0, [92, 252]],
    ['paw', 'sausage', 2, -25, 1, 43, 1, [173, 39]],
    ['heel', 'sausage', 2, 26, 1, 43, 1, [173, 39]],
    ['fore', 'sausage', 2, -20, 1, 43, 0, [173, 39], 0, FAR_LIMB],
    ['hind', 'sausage', 2, 30, 1, 43, 0, [173, 39], 0, FAR_LIMB],
  ],
  run: [
    heave('sausage', [0, 0, SNAP], [0.4, -19, HEAVE], [0.82, -3], [1, 0]),
    hinge('sausage', [0, -0.03], [0.26, 0.17], [0.71, -0.24], [1, -0.03]),
    hinge('pooch', [0, 0.16], [0.27, -0.09], [0.76, 0.33], [1, 0.16]),
    hinge(
      'tail',
      [0, 0.2],
      [0.29, -0.76],
      [0.63, 0.64],
      [0.79, -0.48],
      [1, 0.2],
    ),
    hinge(
      'paw',
      [0, -0.12],
      [0.24, -0.63],
      [0.59, 1.03],
      [0.82, 0.45],
      [1, -0.12],
    ),
    hinge('heel', [0, 0.21], [0.32, -1.18], [0.84, 0.59], [1, 0.21]),
    hinge('fore', [0, -0.73], [0.4, 0.85], [0.66, 0.24], [1, -0.73]),
    hinge('hind', [0, -0.28], [0.46, -0.68], [0.74, 0.89], [1, -0.28]),
  ],
  near: [
    hinge('pooch', [0, 0], [0.31, 0.33], [0.72, -0.51], [1, -0.21]),
    heave('pooch', [0, 0], [0.27, -4], [0.73, 7], [1, 1]),
    hinge('tail', [0, 0], [0.44, -0.62, SNAP], [0.73, 0.76], [1, 0.49]),
    hinge('heel', [0, 0], [0.48, -0.47], [0.76, 0.28], [1, -0.12]),
  ],
};

const magicRabbit: PlayerPlan = {
  id: 'magicrabbit',
  facing: -1,
  cycle: { stride: 86 },
  contact: ['cape', -29, 12],
  muzzle: ['serve', -53, -21],
  joints: [
    ['cape', 'root', 0, 12, 3, 75, 1],
    ['whiskers', 'cape', 1, -14, -12, 64, 3, [133, 231]],
    ['serve', 'cape', 2, -16, -5, 64, 2, [252, 151], -0.27],
    ['shoe', 'root', 3, -9, 9, 44, 0, [179, 32]],
    ['boot', 'root', 3, 3, 9, 44, -1, [179, 32], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.48, -3, 11, 4, -1),
    heave('cape', [0, -2], [0.21, 2], [0.47, -3], [0.69, 1], [1, -2]),
    hinge('cape', [0, -0.06], [0.56, 0.08], [1, -0.06]),
    hinge('whiskers', [0, 0.19], [0.4, -0.21], [0.7, 0.1], [1, 0.19]),
    hinge('serve', [0, -0.1], [0.34, 0.04], [0.77, -0.09], [1, -0.1]),
  ],
  near: [
    hinge('whiskers', [0, 0], [0.34, 0.18], [0.81, -0.16], [1, -0.07]),
    hinge('serve', [0, 0], [0.26, 0.13], [0.59, -0.35], [1, 0.41]),
  ],
  reaction: [
    hinge('cape', [0, 0], [0.63, 0.09], [1, -0.14]),
    hinge('whiskers', [0, 0], [0.48, -0.21], [0.8, 0.34], [1, 0.12]),
    heave('cape', [0, 0], [0.64, 3, SNAP], [1, -5]),
    across('serve', [0, 0], [0.68, 7, HEAVE], [1, -6]),
    hinge('serve', [0, 0], [0.36, -0.2], [0.66, -0.45, SNAP], [1, 0.4]),
  ],
};

const tomato: PlayerPlan = {
  id: 'tomato',
  facing: -1,
  cycle: { period: 0.31 },
  contact: ['pulp', -33, 5],
  joints: [
    ['pulp', 'root', 0, 1, 4, 91, 1],
    ['stem', 'pulp', 1, 1, -32, 54, 2, [138, 175]],
    ['eyes', 'pulp', 2, -11, -10, 64, 4],
    ['howl', 'pulp', 3, -10, 10, 48, 3, [153, 83]],
  ],
  run: [
    hinge('stem', [0, 0.39], [0.42, -0.37], [0.84, 0.46], [1, 0.39]),
    hinge('eyes', [0, 0.14], [0.44, -0.17], [1, 0.14]),
    heave('eyes', [0, -4], [0.34, 3], [0.76, -2], [1, -4]),
    hinge('howl', [0, 0.38], [0.24, -0.2], [0.64, 0.32], [1, 0.38]),
  ],
  near: [
    across('eyes', [0, 5], [0.45, -8], [1, -4]),
    heave('howl', [0, -3], [0.5, 2], [1, -6]),
    hinge('stem', [0, 0], [0.37, -0.4], [1, 0.29]),
    hinge('howl', [0, -0.34], [0.6, 0.16], [1, -0.14]),
  ],
};

/** A full-stretch balloon dog, a wand flick on release and its shrieking fruit. */
export const SLEIGHT = { dachshund, magicRabbit, tomato };
