import { across, heave, hinge } from '../joints';
import { FAR_LIMB, tread } from '../players/steps';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const poodle: PlayerPlan = {
  id: 'poodle',
  facing: -1,
  contact: ['shades', -15, 5],
  cycle: { stride: 97 },
  joints: [
    ['coat', 'root', 0, 0, -4, 67, 3],
    ['shades', 'coat', 1, -12, -17, 72, 5, [150, 178]],
    ['pom', 'coat', 3, 19, -9, 45, 2, [31, 229]],
    ['fore', 'root', 2, -12, 7, 42, 4, [206, 46], -0.52],
    ['hind', 'root', 2, 18, 7, 42, 4, [206, 46], -0.52],
    ['glove', 'root', 2, -18, 7, 40, 1, [206, 46], -0.52, FAR_LIMB],
    ['sock', 'root', 2, 11, 7, 40, 1, [206, 46], -0.52, FAR_LIMB],
  ],
  run: [
    ...tread('fore', 'glove', -0.56, -4, 14, 3, -1),
    ...tread('sock', 'hind', -0.52, -4, 12, 3, -1),
    heave('coat', [0, 0], [0.24, -4], [0.51, 1], [0.77, -4], [1, 0]),
    hinge('shades', [0, 0.07], [0.43, -0.11], [0.79, 0.16], [1, 0.07]),
    hinge(
      'pom',
      [0, 0.62],
      [0.27, -0.27],
      [0.62, 0.68],
      [0.87, -0.01],
      [1, 0.62],
    ),
  ],
  near: [
    hinge('shades', [0, -0.08], [0.51, 0.39, HEAVE], [0.77, -0.24], [1, 0.11]),
    across('shades', [0, 2], [0.51, 4, SNAP], [0.76, -6], [1, -4]),
    hinge('pom', [0, 0], [0.56, 0.12], [1, -0.34]),
  ],
};

const hoover: PlayerPlan = {
  id: 'hoover',
  facing: -1,
  contact: ['fang', -27, -3],
  cycle: { stride: 114 },
  joints: [
    ['canister', 'root', 0, 16, 9, 79, 1],
    ['wheel', 'root', 1, 28, 29, 39, 3],
    ['caster', 'root', 1, -1, 31, 35, 0, [144, 144], 0, FAR_LIMB],
    ['hose', 'canister', 2, -19, -9, -60, 2, [107, 231]],
    ['fang', 'hose', 3, 24, -36, -62, 4, [214, 146]],
  ],
  run: [
    hinge('wheel', [0, -0.1], [0.38, 0.27], [0.83, -0.29], [1, -0.1]),
    hinge('caster', [0, 0, 'linear'], [1, -Math.PI * 2]),
    hinge('canister', [0, -0.06], [0.51, 0.09], [1, -0.06]),
    heave('canister', [0, 0], [0.28, -3], [0.75, 2], [1, 0]),
    hinge('hose', [0, -0.39], [0.46, 0.1], [0.83, -0.53], [1, -0.39]),
    hinge('fang', [0, -0.45], [0.45, 0.18], [0.82, -0.65], [1, -0.45]),
  ],
  near: [
    hinge('hose', [0, 0.07], [0.52, 0.13, HEAVE], [0.87, -0.58], [1, -0.49]),
    hinge('fang', [0, 0], [0.51, 0.16, SNAP], [0.76, -0.38], [1, -0.31]),
    hinge('canister', [0, 0], [0.61, -0.13], [1, 0.08]),
  ],
};

const flatIron: PlayerPlan = {
  id: 'flatiron',
  facing: -1,
  contact: ['plate', 22, -12],
  cycle: { stride: 149 },
  joints: [
    ['plate', 'root', 0, -52, 46, 116, 3, [14, 197]],
    ['handle', 'plate', 1, 56, -29, 88, 1, [144, 220]],
    ['fury', 'handle', 2, -5, -20, 64, 4],
    ['hiss', 'plate', 3, 81, -18, 73, 0, [41, 182], -0.12],
    ['steam', 'plate', 3, 82, -14, 48, 2, [44, 188], 0.39],
  ],
  run: [
    hinge(
      'plate',
      [0, 0],
      [0.33, -0.13, HEAVE],
      [0.53, 0],
      [0.77, -0.09],
      [1, 0],
    ),
    hinge('handle', [0, 0.1], [0.42, -0.15, OVERSHOOT], [0.73, 0.08], [1, 0.1]),
    hinge('fury', [0, -0.2], [0.54, 0.14], [1, -0.2]),
    heave('fury', [0, 7], [0.48, -3], [1, 7]),
    across('hiss', [0, -9], [0.48, 10], [1, -9]),
    hinge('hiss', [0, 0.26], [0.53, -0.42], [1, 0.26]),
    hinge('steam', [0, -0.15], [0.47, 0.36], [1, -0.15]),
  ],
  near: [
    hinge('plate', [0, 0], [0.46, -0.25, HEAVE], [0.73, 0], [1, 0]),
    across('fury', [0, 1], [0.55, 6, SNAP], [1, -9]),
    hinge('handle', [0, -0.05], [0.42, 0.19], [1, -0.24]),
  ],
};

/** The dog trots in high heels. The Hoover bites. The iron blows its top. */
export const APPLIANCES = { poodle, hoover, flatIron };
