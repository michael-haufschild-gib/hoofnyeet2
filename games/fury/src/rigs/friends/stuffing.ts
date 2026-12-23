import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const stuffedHen: PlayerPlan = {
  id: 'stuffedhen',
  facing: -1,
  cycle: { period: 0.44 },
  contact: ['patch', -28, 6],
  joints: [
    ['patch', 'root', 0, 4, 2, 80, 2],
    ['head', 'patch', 1, -23, -14, 61, 4, [170, 205]],
    ['wing', 'patch', 2, 1, -4, 58, 3, [82, 205], 0.21],
    ['beat', 'patch', 2, -15, -6, -51, 1, [82, 205], -0.1, FAR_LIMB],
    ['toe', 'root', 3, -2, 11, 41, 1, [233, 45]],
    ['leg', 'root', 3, 17, 10, 41, 0, [233, 45], 0, FAR_LIMB],
  ],
  run: [
    springboard(15),
    hinge('patch', [0, -0.09], [0.53, 0.14], [1, -0.09]),
    hinge('head', [0, 0.11], [0.34, -0.19], [0.77, 0.15], [1, 0.11]),
    heave('head', [0, 3], [0.31, -7], [0.65, -2], [0.89, 4], [1, 3]),
    hinge(
      'wing',
      [0, -0.39, LATE_SWEEP],
      [0.42, 0.95],
      [0.71, 0.17],
      [1, -0.39],
    ),
    hinge('beat', [0, 0.31], [0.47, -0.76], [0.86, 0.49], [1, 0.31]),
    hinge('toe', [0, -0.11], [0.36, 0.81], [0.74, -0.41], [1, -0.11]),
    hinge('leg', [0, -0.01], [0.46, -1.24], [0.8, 0.25], [1, -0.01]),
  ],
  near: [
    hinge('head', [0, 0], [0.41, 0.37, SNAP], [0.65, -0.33], [1, -0.19]),
    across('head', [0, 0], [0.46, 5], [0.74, -5], [1, -3]),
    hinge('wing', [0, 0], [0.42, -0.36], [0.78, 0.68], [1, 0.74]),
  ],
};

const stuffedDuck: PlayerPlan = {
  id: 'stuffedduck',
  facing: -1,
  cycle: { period: 0.37 },
  contact: ['head', -17, 0],
  joints: [
    ['cotton', 'root', 0, 12, 3, 83, 2],
    ['head', 'cotton', 1, -18, -11, 62, 4, [172, 198]],
    ['fist', 'cotton', 2, 13, -9, 52, 3, [221, 106], 0.03],
    ['paw', 'cotton', 2, -20, -7, 45, 1, [221, 106], 0.31, FAR_LIMB],
    ['web', 'root', 3, 2, 12, 44, 1, [193, 48]],
    ['flipper', 'root', 3, 24, 12, 44, 0, [193, 48], 0, FAR_LIMB],
  ],
  run: [
    springboard(14),
    hinge('cotton', [0, 0.13], [0.45, -0.21], [1, 0.13]),
    hinge('head', [0, -0.13], [0.41, 0.16], [0.85, -0.21], [1, -0.13]),
    heave('head', [0, 0], [0.34, -4], [0.79, 5], [1, 0]),
    hinge('fist', [0, 0.16], [0.49, -0.98], [1, 0.16]),
    hinge('paw', [0, -0.72], [0.43, 0.33], [0.81, -0.54], [1, -0.72]),
    hinge('web', [0, 0.04], [0.42, 0.92], [0.77, -0.26], [1, 0.04]),
    hinge('flipper', [0, 0.01], [0.53, -1.04], [0.83, 0.29], [1, 0.01]),
  ],
  near: [
    across('fist', [0, 2], [0.36, 8, HEAVE], [0.52, -14], [0.74, 6], [1, -8]),
    hinge('fist', [0, 0], [0.52, 0.47], [0.74, -0.31], [1, 0.18]),
    hinge('paw', [0, 0], [0.38, -0.46, SNAP], [0.62, 0.58], [1, -0.12]),
    hinge('head', [0, 0], [0.37, -0.26], [0.71, 0.27], [1, -0.07]),
  ],
};

const fossilLeg: PlayerPlan = {
  id: 'fossilleg',
  facing: -1,
  cycle: { stride: 98 },
  contact: ['crust', -31, 8],
  joints: [
    ['crust', 'root', 0, 6, -10, 87, 2],
    ['grin', 'crust', 1, -12, 6, 63, 3],
    ['cap', 'crust', 2, -14, -18, 54, 4, [142, 187], -0.17],
    ['shoe', 'root', 3, -6, 10, 45, 1, [211, 40]],
    ['boot', 'root', 3, 12, 10, 45, 0, [211, 40], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.41, -3, 11, 6, -5),
    hinge('crust', [0, 0.08], [0.47, -0.14], [1, 0.08]),
    heave('crust', [0, -1], [0.22, 3], [0.46, -2], [0.68, 2], [1, -1]),
    hinge('grin', [0, -0.09], [0.53, 0.13], [1, -0.09]),
    hinge('cap', [0, 0.12], [0.38, -0.27], [0.81, 0.17], [1, 0.12]),
    heave('cap', [0, 0], [0.25, -5], [0.4, 1], [0.71, -6], [1, 0]),
  ],
  near: [
    across('grin', [0, 0], [0.38, 7, SNAP], [0.62, -5], [1, -2]),
    hinge('cap', [0, 0], [0.49, 0.35, OVERSHOOT], [0.74, -0.31], [1, -0.07]),
    across('cap', [0, 0], [0.38, -8], [0.71, 11], [1, 3]),
    heave('grin', [0, 0], [0.53, -3], [1, 6]),
  ],
};

/** Fraying wings, a one-two from a crying duck and a leg running out from under its helmet. */
export const STUFFING = { stuffedHen, stuffedDuck, fossilLeg };
