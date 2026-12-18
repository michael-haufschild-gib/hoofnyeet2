import { FAR_LIMB, tread } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const chickenTrio: PlayerPlan = {
  id: 'chickentrio',
  facing: -1,
  cycle: { period: 0.45 },
  contact: ['rubber', -25, 4],
  joints: [
    ['rubber', 'root', 0, 0, 18, 83, 1],
    ['alto', 'rubber', 1, -21, -22, 49, 2, [142, 266], -0.5],
    ['soprano', 'rubber', 2, -1, -24, 60, 3, [118, 268]],
    ['tenor', 'rubber', 1, 20, -22, -49, 2, [142, 266], 0.41],
    ['wing', 'rubber', 3, 18, 5, -40, 4, [234, 214]],
  ],
  run: [
    heave(
      'rubber',
      [0, -1],
      [0.1, 0, SNAP],
      [0.47, -14, HEAVE],
      [0.89, 0],
      [1, -1],
    ),
    hinge('rubber', [0, -0.05], [0.35, 0.13], [0.78, -0.09], [1, -0.05]),
    hinge('alto', [0, 0.03], [0.47, -0.32], [0.82, 0.24], [1, 0.03]),
    hinge('soprano', [0, 0.31], [0.28, -0.17], [0.72, 0.25], [1, 0.31]),
    hinge('tenor', [0, 0.44], [0.34, -0.19], [0.76, 0.14], [1, 0.44]),
    heave('soprano', [0, -1], [0.21, 1], [0.74, -2], [1, -1]),
    hinge(
      'wing',
      [0, 0.62],
      [0.16, -0.51],
      [0.43, 0.87],
      [0.69, -0.21],
      [1, 0.62],
    ),
  ],
  near: [
    hinge('alto', [0, 0], [0.42, -0.15], [0.71, -0.53], [1, 0.11]),
    hinge('soprano', [0, 0], [0.24, 0.18, SNAP], [0.56, -0.42], [1, -0.17]),
    hinge('tenor', [0, 0], [0.23, 0.34], [0.75, -0.29], [1, -0.31]),
    heave('alto', [0, 0], [0.31, 3], [0.69, -1], [1, 1]),
    heave('tenor', [0, 0], [0.53, 4], [0.89, -1], [1, -1]),
  ],
};

const clownShoe: PlayerPlan = {
  id: 'clownshoe',
  facing: -1,
  cycle: { period: 0.43 },
  contact: ['sole', -37, 10],
  joints: [
    ['sole', 'root', 0, 1, 13, 113, 1],
    ['eyes', 'sole', 1, -13, -23, 69, 3],
    ['teeth', 'sole', 2, -15, 10, 65, 4],
    ['lace', 'sole', 3, 14, -19, 61, 2, [102, 129]],
  ],
  run: [
    heave(
      'sole',
      [0, -2],
      [0.12, 0, SNAP],
      [0.4, -28, HEAVE],
      [0.93, -2],
      [1, -2],
    ),
    hinge(
      'sole',
      [0, -0.08],
      [0.31, 0.44],
      [0.64, -0.42],
      [0.89, -0.14],
      [1, -0.08],
    ),
    hinge('eyes', [0, 0.12], [0.41, -0.24], [0.76, 0.18], [1, 0.12]),
    heave('eyes', [0, -4], [0.17, 4], [0.69, -10], [1, -4]),
    hinge('lace', [0, -0.42], [0.32, 0.67], [0.78, -0.81], [1, -0.42]),
    hinge('teeth', [0, 0.09], [0.26, -0.09], [0.67, 0.15], [1, 0.09]),
  ],
  near: [
    across('eyes', [0, 0], [0.23, 9], [0.58, -6], [1, -11]),
    across('teeth', [0, 0], [0.34, 7, SNAP], [0.6, -10], [1, -4]),
    heave('teeth', [0, 0], [0.31, -1], [0.68, 3], [1, -1]),
    hinge('lace', [0, 0], [0.52, 0.45], [1, -0.52]),
  ],
};

const crocMaster: PlayerPlan = {
  id: 'crocmaster',
  facing: -1,
  cycle: { stride: 108 },
  contact: ['tux', -31, 0],
  joints: [
    ['tux', 'root', 0, 8, 6, 82, 1],
    ['snap', 'tux', 1, -5, -16, 67, 3, [180, 224]],
    ['cane', 'tux', 2, -3, 0, -51, 4, [72, 159]],
    ['boot', 'root', 3, 12, 17, 40, 2, [194, 64]],
    ['leg', 'root', 3, -11, 17, 40, 0, [194, 64], 0, FAR_LIMB],
  ],
  run: [
    ...tread('leg', 'boot', -0.39, -3, 8, 2.5, -3),
    heave('tux', [0, -2], [0.15, 2], [0.49, -2], [0.69, 2], [1, -2]),
    hinge('tux', [0, -0.06], [0.44, 0.06], [1, -0.06]),
    hinge('snap', [0, 0.14], [0.41, -0.16], [0.84, 0.25], [1, 0.14]),
    hinge('cane', [0, -0.38], [0.42, -0.07], [0.68, -0.47], [1, -0.38]),
  ],
  near: [
    across('snap', [0, 0], [0.31, 4], [0.67, -4], [1, -2]),
    hinge('snap', [0, 0], [0.25, 0.29, OVERSHOOT], [0.67, -0.34], [1, 0.11]),
    across('cane', [0, 0], [0.46, -13], [0.85, -10], [1, -3]),
    hinge('cane', [0, 0], [0.36, 0.34], [0.71, -0.59], [1, 0.22]),
  ],
};

/** A dissonant trio, a shoe with a death wish and a ringmaster trying to conduct them all. */
export const PEANUTS = { chickenTrio, clownShoe, crocMaster };
