import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const strayEye: PlayerPlan = {
  id: 'strayeye',
  facing: -1,
  cycle: { stride: 109 },
  contact: ['white', -29, 5],
  joints: [
    ['white', 'root', 0, -9, 8, 84, 3],
    ['iris', 'white', 1, -9, 0, 56, 4],
    ['nerve', 'white', 2, 17, 7, 65, 1, [48, 123], 0.12],
    ['drip', 'nerve', 3, 48, -6, 25, 2, [147, 53]],
  ],
  run: [
    springboard(21),
    hinge('white', [0, -0.04], [0.42, -0.21], [0.7, 0.19], [1, -0.04]),
    heave(
      'iris',
      [0, 7],
      [0.16, 4, SNAP],
      [0.38, -10],
      [0.51, -8],
      [0.86, 9],
      [1, 7],
    ),
    hinge('nerve', [0, -0.31], [0.41, 0.47], [0.84, -0.56], [1, -0.31]),
    hinge(
      'drip',
      [0, -0.73],
      [0.28, -0.18],
      [0.6, -1.16],
      [0.91, -0.83],
      [1, -0.73],
    ),
  ],
  near: [
    across(
      'iris',
      [0, 0],
      [0.27, 17, SNAP],
      [0.41, -3],
      [0.68, 6, SNAP],
      [0.81, -5],
      [1, -4],
    ),
    heave('iris', [0, 0], [0.33, -2], [0.56, 3], [1, -1]),
    hinge('nerve', [0, 0], [0.32, -0.31], [0.77, 0.24], [1, 0.05]),
    hinge('drip', [0, 0], [0.52, 0.49], [0.81, -0.54], [1, -0.33]),
  ],
};

const countKidney: PlayerPlan = {
  id: 'countkidney',
  facing: -1,
  cycle: { stride: 129 },
  contact: ['medal', -15, 12],
  joints: [
    ['medal', 'root', 0, -6, -10, 79, 3],
    ['cloak', 'medal', 2, 9, 5, 94, 0, [108, 118], -0.08],
    ['fangs', 'medal', 1, -3, -4, 52, 4],
    ['shoe', 'root', 3, -15, 12, 44, 2, [158, 45]],
    ['boot', 'root', 3, 8, 12, 44, 1, [158, 45], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.43, -4, 12, 1.5, -1.5),
    hinge('medal', [0, -0.08], [0.49, 0.09], [1, -0.08]),
    heave('medal', [0, -2], [0.22, 2], [0.48, -3], [0.69, 1], [1, -2]),
    hinge('cloak', [0, -0.36], [0.43, 0.12], [0.86, -0.49], [1, -0.36]),
    across('cloak', [0, 2], [0.54, 10], [1, 2]),
    hinge('fangs', [0, 0.16], [0.55, -0.14], [1, 0.16]),
  ],
  near: [
    hinge('cloak', [0, 0], [0.41, 0.24, HEAVE], [0.7, -0.43], [1, -0.33]),
    heave('cloak', [0, -5], [0.39, -11], [0.77, -6], [1, -8]),
    across('fangs', [0, 2], [0.38, 8, OVERSHOOT], [0.6, -5], [1, -2]),
    heave('fangs', [0, 1], [0.46, -8], [0.68, 6], [1, 4]),
    hinge('medal', [0, 0], [0.33, 0.11], [0.72, -0.14], [1, -0.07]),
  ],
};

const gob: PlayerPlan = {
  id: 'gob',
  facing: -1,
  cycle: { period: 0.55 },
  contact: ['gold', -37, 1],
  joints: [
    ['throat', 'root', 2, 0, 5, 76, 0],
    ['gold', 'throat', 1, 1, 14, 96, 2],
    ['enamel', 'throat', 0, 0, -18, 98, 4],
    ['tongue', 'throat', 3, 3, 0, 57, 3, [218, 74]],
  ],
  run: [
    springboard(12),
    hinge(
      'enamel',
      [0, -0.07],
      [0.34, 0.27],
      [0.67, 0.36, HEAVE],
      [0.88, -0.13],
      [1, -0.07],
    ),
    heave('enamel', [0, 9], [0.32, -8], [0.61, -12, HEAVE], [0.86, 11], [1, 9]),
    hinge('gold', [0, 0.01], [0.52, -0.18], [0.86, 0.07], [1, 0.01]),
    heave('gold', [0, -2], [0.42, 5], [0.79, -1], [1, -2]),
    across(
      'tongue',
      [0, 9],
      [0.18, 3],
      [0.42, -10],
      [0.65, -12, SNAP],
      [0.84, 10],
      [1, 9],
    ),
    heave('tongue', [0, -16], [0.43, 2], [0.61, 5], [0.82, -13], [1, -16]),
    hinge('tongue', [0, 0.08], [0.33, 0.23], [0.67, -0.33], [1, 0.08]),
  ],
  near: [
    hinge('enamel', [0, 0], [0.44, -0.21], [0.73, 0.18], [1, 0.06]),
    heave('enamel', [0, 0], [0.27, 3, SNAP], [0.52, -6], [1, -4]),
    across('tongue', [0, 0], [0.34, 6], [0.71, -6], [1, -3]),
    hinge('tongue', [0, 0], [0.4, -0.11], [0.78, 0.27], [1, 0.14]),
  ],
};

/** A frantic double take, a vampire flourishing his cloak and one ill-timed lick. */
export const FANGS = { strayEye, countKidney, gob };
