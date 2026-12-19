import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const bigToe: PlayerPlan = {
  id: 'bigtoe',
  facing: -1,
  cycle: { stride: 126 },
  contact: ['nail', -17, -17],
  crown: ['nail', 4, -68],
  joints: [
    ['nail', 'root', 0, -3, 20, 89, 2, [144, 227]],
    ['knuckle', 'root', 1, -8, 15, 50, 1, [138, 184], Math.PI],
    ['tag', 'nail', 2, 19, -16, 41, 3, [174, 31]],
    ['tongue', 'nail', 3, -5, -19, 39, 4, [184, 43]],
  ],
  run: [
    springboard(15),
    hinge('knuckle', [0, -0.07], [0.22, -0.38], [0.67, 0.46], [1, -0.07]),
    hinge('nail', [0, -0.11], [0.34, 0.13], [0.73, -0.16], [1, -0.11]),
    heave('nail', [0, 0], [0.14, 5], [0.51, -4], [0.78, 1], [1, 0]),
    hinge('tag', [0, -0.81], [0.3, -0.28], [0.62, -1.39], [1, -0.81]),
    hinge('tongue', [0, 0.56], [0.23, 0.11], [0.61, 0.91], [1, 0.56]),
  ],
  near: [
    hinge('nail', [0, 0], [0.44, 0.13], [0.81, -0.12], [1, -0.06]),
    hinge('tongue', [0, 0], [0.39, -0.4, SNAP], [0.71, 0.55], [1, 0.38]),
    hinge('tag', [0, 0], [0.53, 0.26], [0.82, -0.37], [1, 0]),
  ],
};

const icedHam: PlayerPlan = {
  id: 'icedham',
  facing: -1,
  cycle: { stride: 191 },
  contact: ['snout', -24, -1],
  crown: ['ice', 0, -42],
  joints: [
    ['ice', 'root', 0, 4, -3, 94, 2],
    ['snout', 'ice', 1, -13, -2, 67, 3, [144, 144], 0, 0xddeaffff],
    ['ear', 'ice', 2, 27, -25, 39, 4, [62, 155]],
    ['skate', 'root', 3, -12, 26.1, 42, 1, [144, 78]],
    ['blade', 'root', 3, 16, 26.1, 42, 0, [144, 78], 0, FAR_LIMB],
  ],
  run: [
    across('skate', [0, -11, 'linear'], [0.56, 10], [0.8, -7], [1, -11]),
    across('blade', [0, 9], [0.28, -6], [0.5, -10, 'linear'], [1, 9]),
    hinge('skate', [0, 0.12], [0.53, -0.09], [0.68, -0.44], [1, 0.12]),
    hinge('blade', [0, -0.08], [0.2, -0.5], [0.5, 0.18], [1, -0.08]),
    heave('skate', [0, 0], [0.51, 0], [0.7, -8], [1, 0]),
    heave('blade', [0, 0], [0.23, -7], [0.5, 0], [1, 0]),
    hinge('ice', [0, -0.06], [0.42, 0.09], [0.81, -0.09], [1, -0.06]),
    across('ice', [0, -4], [0.49, 5], [1, -4]),
    hinge(
      'ear',
      [0, 0.2],
      [0.22, -0.32],
      [0.57, 0.21],
      [0.79, -0.17],
      [1, 0.2],
    ),
  ],
  near: [
    hinge('ice', [0, 0], [0.36, -0.06], [0.72, 0.08], [1, 0.05]),
    across('snout', [0, 0], [0.43, 5, OVERSHOOT], [0.68, -6], [1, -2]),
    hinge('snout', [0, 0], [0.51, -0.09], [1, 0.08]),
    hinge('ear', [0, 0], [0.46, 0.25], [0.84, -0.33], [1, -0.16]),
  ],
};

const stBernard: PlayerPlan = {
  id: 'stbernard',
  facing: -1,
  cycle: { stride: 119 },
  contact: ['muzzle', -36, 15],
  crown: ['muzzle', -9, -33],
  joints: [
    ['coat', 'root', 0, 16, -4, 95, 2],
    ['muzzle', 'coat', 1, -24, -13, 72, 4, [201, 152]],
    ['keg', 'muzzle', 3, -33, 16, 53, 3, [62, 98]],
    ['paw', 'root', 2, -8, 3, 51, 1, [192, 60], -0.5],
    ['wrist', 'root', 2, 1, 3, 51, 0, [192, 60], -0.5, FAR_LIMB],
    ['hock', 'root', 2, 26, 3, 51, 1, [192, 60], -0.5],
    ['heel', 'root', 2, 34, 3, 51, 0, [192, 60], -0.5, FAR_LIMB],
  ],
  run: [
    ...tread('paw', 'wrist', -0.41, -7, 13, 4, 1),
    ...tread('heel', 'hock', -0.41, -7, 11, 4, 1),
    heave('coat', [0, -4], [0.18, 3], [0.46, -3], [0.69, 2], [1, -4]),
    hinge('coat', [0, 0.08], [0.41, -0.1], [0.72, 0.04], [1, 0.08]),
    hinge(
      'muzzle',
      [0, -0.21],
      [0.24, 0.13],
      [0.53, -0.16],
      [0.82, 0.07],
      [1, -0.21],
    ),
    hinge('keg', [0, -0.28], [0.36, 0.2], [0.7, -0.15], [1, -0.28]),
  ],
  near: [
    hinge('muzzle', [0, 0], [0.32, 0.19], [0.69, -0.21], [1, -0.04]),
    heave('muzzle', [0, 0], [0.38, -4, HEAVE], [0.73, 5], [1, 1]),
    hinge('keg', [0, 0], [0.51, -0.32], [0.84, 0.21], [1, 0.05]),
  ],
};

/** A toe pogoing on the bone, a skater losing a blade and the dog too thirsty to let go. */
export const FREEZER = { bigToe, icedHam, stBernard };
