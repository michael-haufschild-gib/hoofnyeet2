import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { OVERSHOOT, SNAP } from '../pony-keys';
import { FAR_LIMB, tread } from '../players/steps';

const sheep: PlayerPlan = {
  id: 'sheep',
  facing: 1,
  cycle: { stride: 76 },
  contact: ['fleece', 34, 12],
  joints: [
    ['fleece', 'root', 0, -8, 5, 97, 2],
    ['face', 'fleece', [1, 3], 25, -16, 74, 3, [122, 196]],
    ['hock', 'root', 2, -25, 21, 34, 1, [143, 57]],
    ['ankle', 'root', 2, 14, 21, 34, 1, [143, 57]],
    ['back', 'root', 2, -21, 21, 34, 0, [143, 57], 0, FAR_LIMB],
    ['front', 'root', 2, 18, 21, 34, 0, [143, 57], 0, FAR_LIMB],
  ],
  run: [
    ...tread('hock', 'back', 0.62, 3, 7, 2, 3),
    ...tread('front', 'ankle', 0.62, 3, 9, 2, 3),
    heave('fleece', [0, -4], [0.17, 2], [0.46, -4], [0.68, 1], [1, -4]),
    hinge('fleece', [0, 0.08], [0.39, -0.11], [1, 0.08]),
    hinge(
      'face',
      [0, -0.13],
      [0.32, 0.13],
      [0.55, -0.18],
      [0.77, 0.07],
      [1, -0.13],
    ),
  ],
  near: [
    reveal('face', [0, 1], [0.48, 3]),
    across('face', [0, 0], [0.41, 5], [0.5, -7], [0.74, -4], [1, 0]),
    hinge(
      'face',
      [0, 0],
      [0.43, 0.13, SNAP],
      [0.54, -0.29],
      [0.78, -0.12],
      [1, 0.17],
    ),
    heave('fleece', [0, 0], [0.43, 1, OVERSHOOT], [0.6, -7], [1, 0]),
  ],
};

const goose: PlayerPlan = {
  id: 'goose',
  facing: -1,
  cycle: { stride: 68 },
  contact: ['chest', -27, 5],
  joints: [
    ['chest', 'root', 0, 4, 5, 86, 1],
    ['snob', 'chest', 1, -16, -6, 72, 0, [155, 239]],
    ['wing', 'chest', 3, -16, -8, 65, 3, [48, 96]],
    ['paddle', 'root', 2, -7, 19, 32.5, 0, [198, 30]],
    ['web', 'root', 2, 8, 19, 32.5, -1, [198, 30], 0, FAR_LIMB],
  ],
  run: [
    ...tread('paddle', 'web', -0.55, -4, 9, 5, -2),
    hinge('chest', [0, 0.13], [0.46, -0.1], [1, 0.13]),
    heave('chest', [0, -2], [0.19, 1], [0.51, -4], [0.7, 2], [1, -2]),
    hinge('snob', [0, -0.09], [0.42, 0.08], [0.71, -0.18], [1, -0.09]),
    across('snob', [0, -3], [0.24, 3], [0.5, -5], [0.86, 4], [1, -3]),
    hinge('wing', [0, -0.17], [0.38, 0.16], [0.7, -0.27], [1, -0.17]),
  ],
  near: [
    hinge('wing', [0, 0], [0.27, -0.22], [0.8, -1.27], [1, -0.28]),
    hinge('snob', [0, 0], [0.44, 0.36, SNAP], [0.79, -0.35], [1, -0.27]),
    heave('snob', [0, 0], [0.36, 5], [0.72, -4], [1, 4]),
  ],
};

const flexPig: PlayerPlan = {
  id: 'flexpig',
  facing: 1,
  cycle: { stride: 109 },
  contact: ['gut', 29, 7],
  joints: [
    ['gut', 'root', 0, -3, 3, 78, 1],
    ['chin', 'gut', 1, 6, -18, 58, 3, [145, 203]],
    ['curl', 'gut', 3, -14, -9, -52, 4, [74, 218]],
    ['punch', 'gut', 3, 18, -10, 53, 0, [74, 218], 0, FAR_LIMB],
    ['knee', 'root', 2, -19, 18, 37, 2, [111, 53]],
    ['thigh', 'root', 2, 13, 18, 37, -1, [111, 53], 0, FAR_LIMB],
  ],
  run: [
    ...tread('knee', 'thigh', 0.46, 3, 7, 4, -2),
    heave('gut', [0, -2], [0.16, 2], [0.46, -3], [0.68, 3], [1, -2]),
    hinge('gut', [0, 0.05], [0.38, -0.11], [1, 0.05]),
    hinge('chin', [0, 0.07], [0.25, -0.16], [0.68, 0.15], [1, 0.07]),
    hinge('curl', [0, -0.27], [0.3, -0.64], [0.65, 0.17], [1, -0.27]),
    hinge('punch', [0, 0.08], [0.62, 0.71], [1, 0.08]),
  ],
  near: [
    hinge(
      'punch',
      [0, 0],
      [0.34, 0.31, SNAP],
      [0.51, -0.52],
      [0.83, -0.37],
      [1, 0.36],
    ),
    hinge(
      'curl',
      [0, 0],
      [0.34, -0.37, SNAP],
      [0.51, 0.44],
      [0.83, 0.28],
      [1, -0.4],
    ),
    hinge('chin', [0, 0], [0.43, 0.16], [0.57, -0.31], [1, -0.19]),
    across('gut', [0, 0], [0.35, -1], [0.64, 4], [1, 5]),
  ],
};

/** A lamb's double take, a snooty wing salute and a double biceps pose. */
export const PADDOCK = { sheep, goose, flexPig };
