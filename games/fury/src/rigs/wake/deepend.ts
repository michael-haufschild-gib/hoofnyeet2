import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const soggy: PlayerPlan = {
  id: 'soggy',
  facing: -1,
  cycle: { stride: 121 },
  contact: ['duck', -33, 1],
  crown: ['skull', 7, -37],
  joints: [
    ['duck', 'root', 0, -4, 5, 87, 2],
    ['ribs', 'duck', 1, 12, -13, 55, 3],
    ['skull', 'ribs', 2, -4, -11, 53, 4, [150, 218]],
    ['knee', 'root', 3, -5, 10, 42, 1, [163, 29]],
    ['shin', 'root', 3, 14, 10, 42, 0, [163, 29], 0, FAR_LIMB],
  ],
  run: [
    ...tread('knee', 'shin', -0.58, -6, 12, 6, 1),
    heave('duck', [0, -1], [0.15, 3], [0.43, -3], [0.65, 2], [1, -1]),
    hinge('duck', [0, -0.13], [0.4, 0.15], [0.86, -0.18], [1, -0.13]),
    hinge('ribs', [0, 0.12], [0.35, -0.2], [0.79, 0.15], [1, 0.12]),
    heave('ribs', [0, -3], [0.22, 3], [0.51, -2], [0.76, 4], [1, -3]),
    hinge(
      'skull',
      [0, -0.22],
      [0.27, 0.19],
      [0.54, -0.11],
      [0.74, 0.17],
      [1, -0.22],
    ),
  ],
  near: [
    across('ribs', [0, 0], [0.36, 6], [0.72, -6], [1, -4]),
    heave('ribs', [0, 0], [0.35, 4], [0.72, -4], [1, 4]),
    hinge('skull', [0, 0], [0.28, 0.16], [0.75, -0.27], [1, -0.14]),
    hinge('duck', [0, 0], [0.46, -0.1], [0.72, 0.12], [1, 0.07]),
  ],
};

const cork: PlayerPlan = {
  id: 'cork',
  facing: -1,
  cycle: { stride: 139 },
  contact: ['jab', -22, 1],
  crown: ['links', 1, -26],
  joints: [
    ['plug', 'root', 0, -6, 11, 76, 2],
    ['jab', 'plug', 1, -21, 4, 35, 0, [236, 146]],
    ['guard', 'plug', 1, 21, 7, -35, 3, [236, 146]],
    ['links', 'plug', 2, 0, -30, 32, 1, [144, 251], 0.43],
    ['chain', 'links', 2, 0, -23, 33, 1, [144, 254], 1.12],
    ['hook', 'chain', 3, 0, -24, 42, 4, [164, 38], -1.55],
  ],
  run: [
    springboard(13),
    hinge(
      'plug',
      [0, -0.01],
      [0.18, 0.02],
      [0.5, -0.19],
      [0.84, 0.1],
      [1, -0.01],
    ),
    hinge('jab', [0, -0.32], [0.33, 0.5], [0.76, -0.41], [1, -0.32]),
    hinge(
      'guard',
      [0, 0.39],
      [0.27, -0.51],
      [0.55, 0.22],
      [0.86, -0.14],
      [1, 0.39],
    ),
    hinge('links', [0, 0.17], [0.36, -0.14], [0.78, 0.26], [1, 0.17]),
    hinge(
      'chain',
      [0, 0.29],
      [0.23, 0.39],
      [0.53, -0.2],
      [0.91, 0.26],
      [1, 0.29],
    ),
    hinge('hook', [0, 0.05], [0.28, -0.54], [0.63, 0.42], [1, 0.05]),
  ],
  near: [
    across('jab', [0, 0], [0.43, 7, OVERSHOOT], [0.7, -5], [1, -3]),
    hinge('jab', [0, 0], [0.4, 0.39], [0.71, 0.15], [1, -0.12]),
    hinge('guard', [0, 0], [0.5, -0.36], [1, 0.31]),
    hinge('links', [0, 0], [0.49, 0.23, HEAVE], [0.82, -0.19], [1, -0.15]),
    hinge('hook', [0, 0], [0.4, -0.29], [0.69, 0.38], [1, 0.16]),
  ],
};

const bellyFlop: PlayerPlan = {
  id: 'bellyflop',
  facing: -1,
  cycle: { period: 0.47 },
  contact: ['goggles', -21, -6],
  crown: ['goggles', 1, -37],
  joints: [
    ['briefs', 'root', 0, 4, -1, 92, 3],
    ['goggles', 'briefs', 1, -27, 0, 67, 5, [173, 180]],
    ['fin', 'briefs', 2, 23, 10, 49, 2, [90, 47], -1.11],
    ['flipper', 'briefs', 2, 18, 17, 44, 1, [90, 47], -0.78, FAR_LIMB],
    ['wing', 'briefs', 3, 8, -2, 60, 4, [47, 146]],
    ['tip', 'briefs', 3, -12, -16, -52, 0, [47, 146], 0, FAR_LIMB],
  ],
  run: [
    heave('briefs', [0, -8], [0.38, 4], [0.76, -10], [1, -8]),
    hinge('briefs', [0, 0.11], [0.39, -0.14], [0.83, 0.16], [1, 0.11]),
    hinge(
      'wing',
      [0, -0.59, LATE_SWEEP],
      [0.44, 0.89],
      [0.62, 0.64],
      [0.9, -0.71],
      [1, -0.59],
    ),
    hinge('tip', [0, 0.75], [0.41, -0.5], [0.64, -0.32], [1, 0.75]),
    hinge(
      'fin',
      [0, -0.32],
      [0.22, 0.46],
      [0.48, -0.21],
      [0.8, 0.3],
      [1, -0.32],
    ),
    hinge(
      'flipper',
      [0, 0.31],
      [0.3, -0.51],
      [0.57, 0.27],
      [0.81, -0.4],
      [1, 0.31],
    ),
    hinge('goggles', [0, -0.11], [0.31, 0.18], [0.56, -0.25], [1, -0.11]),
  ],
  near: [
    hinge('briefs', [0, 0], [0.38, 0.08, HEAVE], [0.84, -0.24], [1, -0.16]),
    heave('briefs', [0, 0], [0.51, -4], [1, 4]),
    across('goggles', [0, 0], [0.44, 5, SNAP], [0.7, -8], [1, -6]),
    hinge('goggles', [0, 0], [0.39, -0.3], [0.78, 0.37], [1, 0.23]),
    hinge('wing', [0, 0], [0.58, -0.41], [1, 0.28]),
  ],
};

/** A lifeguard whistles through his teeth, a stopper jabs and a turkey comes in belly first. */
export const DEEPEND = { soggy, cork, bellyFlop };
