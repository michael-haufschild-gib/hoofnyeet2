import { across, heave, hinge } from '../joints';
import { FAR_LIMB, springboard } from '../players/steps';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const pantsPig: PlayerPlan = {
  id: 'pantspig',
  facing: -1,
  contact: ['huff', -17, 2],
  cycle: { stride: 120 },
  joints: [
    ['belly', 'root', 0, 5, 1, -81, 2],
    ['huff', 'belly', 1, 12, -20, -75, 4, [155, 164]],
    ['briefs', 'belly', 2, 3, 14, -69, 3],
    ['tug', 'belly', 3, -14, -2, -32, 5, [222, 47]],
    ['leg', 'root', 3, -12, 21, 33, 1, [218, 67]],
    ['foot', 'root', 3, 18, 20, -33, 0, [218, 67], 0, FAR_LIMB],
  ],
  run: [
    springboard(14),
    hinge('belly', [0, 0], [0.41, 0.14], [0.77, -0.13], [1, 0]),
    hinge('huff', [0, -0.13], [0.29, 0.21], [0.68, -0.16], [1, -0.13]),
    heave('briefs', [0, 3], [0.3, -3], [0.72, 9, SNAP], [1, 3]),
    hinge('briefs', [0, 0.07], [0.63, -0.12], [1, 0.07]),
    hinge('tug', [0, -0.23], [0.25, 0.34], [0.7, -0.16], [1, -0.23]),
    hinge('leg', [0, -0.26], [0.51, 0.32], [1, -0.26]),
    hinge('foot', [0, 0.31], [0.43, -0.34], [1, 0.31]),
  ],
  near: [
    heave('briefs', [0, 0], [0.49, 5, HEAVE], [0.75, -6, OVERSHOOT], [1, -3]),
    heave('tug', [0, 0], [0.45, 5], [0.76, -6], [1, -4]),
    across('huff', [0, -1], [0.38, 1], [1, 3]),
  ],
};

const baconCano: PlayerPlan = {
  id: 'baconcano',
  facing: -1,
  contact: ['vent', -25, 11],
  cycle: { period: 0.82 },
  joints: [
    ['vent', 'root', 0, 0, 15, 95, 4],
    ['smog', 'vent', 3, 0, -25, 68, 1],
    ['rashers', 'vent', 1, -1, -27, 65, 2],
    ['pork', 'rashers', 2, -4, -16, 47, 3],
  ],
  run: [
    springboard(6),
    hinge('vent', [0, 0.02], [0.43, -0.09], [0.74, 0.05], [1, 0.02]),
    heave('smog', [0, 8], [0.31, -4], [0.59, -11, HEAVE], [1, 8]),
    hinge('smog', [0, -0.34], [0.48, 0.49], [1, -0.34]),
    heave(
      'rashers',
      [0, 9],
      [0.19, 10, SNAP],
      [0.49, -11, HEAVE],
      [0.93, 9],
      [1, 9],
    ),
    hinge(
      'rashers',
      [0, 0.26],
      [0.28, -0.17],
      [0.54, 0.25],
      [0.82, -0.24],
      [1, 0.26],
    ),
    hinge('pork', [0, -0.21], [0.35, 0.26], [0.81, -0.31], [1, -0.21]),
  ],
  near: [
    across('pork', [0, 3], [0.47, -4], [1, -11]),
    heave('pork', [0, -1], [0.64, -9], [1, -6]),
    hinge('rashers', [0, 0.01], [0.52, 0.16], [1, -0.21]),
  ],
};

const rexRoyal: PlayerPlan = {
  id: 'rexroyal',
  facing: -1,
  contact: ['crown', 30, -12],
  cycle: { stride: 126 },
  joints: [
    ['tail', 'root', 0, 12, 7, -82, 2],
    ['crown', 'tail', 1, 20, -22, 71, 4, [111, 198]],
    ['drumstick', 'crown', 3, 18, 9, -49, 5, [204, 86], 0.42],
    ['paw', 'tail', 2, 16, -3, 26, 3, [77, 69], -0.22],
    ['leg', 'root', 2, 4, 15, -42, 3, [79, 62]],
    ['foot', 'root', 2, 24, 14, -42, 1, [79, 62], 0, FAR_LIMB],
  ],
  run: [
    springboard(10),
    hinge('tail', [0, 0], [0.33, 0.14], [0.72, -0.04], [1, 0]),
    hinge('crown', [0, -0.09], [0.32, 0.18], [0.66, -0.14], [1, -0.09]),
    hinge('drumstick', [0, -0.49], [0.31, 0.42], [0.73, -0.22], [1, -0.49]),
    hinge('paw', [0, -0.47], [0.53, 0.35], [1, -0.47]),
    hinge('leg', [0, 0.12], [0.46, 0.63], [0.89, -0.09], [1, 0.12]),
    hinge('foot', [0, 0.18], [0.52, -0.49], [1, 0.18]),
  ],
  near: [
    across('drumstick', [0, 3], [0.42, 6, HEAVE], [0.62, -3, SNAP], [1, 7]),
    hinge('drumstick', [0, 0], [0.56, 0.51], [1, -0.21]),
    hinge('crown', [0, 0], [0.43, 0.16], [1, -0.19]),
  ],
};

/** A pig yanks up his pants. His cousin erupts. The king gets lunch. */
export const CRETACEOUS = { pantsPig, baconCano, rexRoyal };
