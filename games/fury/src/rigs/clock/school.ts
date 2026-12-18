import { across, heave, hinge } from '../joints';
import { FAR_LIMB, strut, tread } from '../players/steps';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const dentist: PlayerPlan = {
  id: 'dentist',
  facing: -1,
  contact: ['pliers', -34, -12],
  cycle: { stride: 112 },
  joints: [
    ['coat', 'root', 0, 6, 7, 61, 1],
    ['bucky', 'coat', 1, -7, -20, 65, 3, [138, 203]],
    ['pliers', 'coat', 2, -13, 1, 74, 4, [228, 176], -0.27],
    ['shoe', 'root', 3, -5, 13, -42, 0, [109, 40]],
    ['boot', 'root', 3, 14, 13, -41, 0, [109, 40], 0, FAR_LIMB],
  ],
  run: [
    ...strut(8, 0.46, 13),
    heave('coat', [0, 0], [0.21, -4], [0.51, 1], [0.77, -5], [1, 0]),
    hinge('coat', [0, 0.05], [0.46, -0.09], [1, 0.05]),
    hinge('bucky', [0, -0.14], [0.24, 0.21], [0.69, -0.23], [1, -0.14]),
    hinge('pliers', [0, -0.21], [0.39, 0.44, HEAVE], [0.64, -0.32], [1, -0.21]),
    across('pliers', [0, 3], [0.52, -6], [0.86, 6], [1, 3]),
  ],
  near: [
    across('pliers', [0, 3], [0.54, 12, SNAP], [0.71, -11], [1, -7]),
    hinge('pliers', [0, 0], [0.48, 0.32], [0.7, -0.19], [1, 0.24]),
    hinge('bucky', [0, 0], [0.5, 0.24], [1, -0.19]),
    heave('bucky', [0, -1], [0.58, -4, HEAVE], [1, 3]),
  ],
};

const guinea: PlayerPlan = {
  id: 'guinea',
  facing: -1,
  contact: ['remote', -50, -18],
  muzzle: ['remote', -50, -18],
  cycle: { stride: 98 },
  joints: [
    ['coat', 'root', 0, 4, 6, 72, 2],
    ['panic', 'coat', 1, -4, -20, 67, 3, [146, 208]],
    ['remote', 'coat', 2, -9, 5, 82, 4, [230, 199], -0.22],
    ['heel', 'root', 3, -7, 15, -37, 1, [91, 29]],
    ['toe', 'root', 3, 12, 15, -36, 0, [91, 29], 0, FAR_LIMB],
  ],
  run: [
    ...tread('heel', 'toe', -0.45, -5, 11, 3, -4),
    heave('coat', [0, 1], [0.26, -3], [0.51, 2], [0.78, -3], [1, 1]),
    hinge('coat', [0, -0.05], [0.42, 0.08], [1, -0.05]),
    hinge('panic', [0, 0.16], [0.33, -0.14], [0.76, 0.27], [1, 0.16]),
    hinge('remote', [0, -0.16], [0.48, 0.14], [1, -0.16]),
  ],
  near: [
    across('remote', [0, 6], [0.57, 0], [1, -10]),
    hinge('remote', [0, 0], [0.5, 0.12], [0.71, -0.21], [1, 0.31]),
    hinge('panic', [0, -0.08], [0.48, 0.13], [1, -0.28]),
  ],
  reaction: [
    across('remote', [0, 0], [0.28, 5, HEAVE], [0.68, -15], [1, -22]),
    heave('remote', [0, 0], [0.24, 4], [0.65, -6], [1, -9]),
    hinge('remote', [0, 0], [0.25, -0.26], [0.72, 0.64], [1, 0.4]),
    hinge('panic', [0, 0], [0.45, 0.22], [0.75, -0.31], [1, 0.28]),
    across('panic', [0, 0], [0.54, 7], [1, 1]),
    hinge('coat', [0, 0], [0.36, 0.11], [0.93, -0.14], [1, -0.1]),
  ],
};

const cog: PlayerPlan = {
  id: 'cog',
  facing: -1,
  contact: ['heart', -23, -1],
  cycle: { stride: 286 },
  joints: [
    ['wheel', 'root', 0, 0, 0, 103, 0],
    ['heart', 'root', 1, 0, 0, 75, 1],
    ['stare', 'heart', 2, -2, -6, 50, 2],
    ['screw', 'heart', 3, -1, 17, 17, 3],
  ],
  run: [
    hinge('wheel', [0, 0, 'linear'], [1, -2 * Math.PI]),
    hinge('heart', [0, 0.04], [0.45, -0.17], [0.79, 0.17], [1, 0.04]),
    heave('stare', [0, 3], [0.2, -5], [0.59, 2, SNAP], [0.74, -4], [1, 3]),
    hinge('stare', [0, -0.07], [0.47, 0.13], [1, -0.07]),
    hinge('screw', [0, 0, 'linear'], [1, 2 * Math.PI]),
  ],
  near: [
    across('stare', [0, 4], [0.51, -6, OVERSHOOT], [1, -3]),
    hinge('stare', [0, 0], [0.64, -0.27], [1, 0.18]),
    heave('screw', [0, -3], [0.75, -2], [1, 3]),
  ],
};

/** A rabbit pulling molars and a professor who can summon a heart with a screw loose. */
export const SCHOOL = { dentist, guinea, cog };
