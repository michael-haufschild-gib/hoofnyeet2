import { FAR_LIMB } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const whale: PlayerPlan = {
  id: 'whale',
  facing: -1,
  cycle: { stride: 136 },
  contact: ['basin', -37, 5],
  joints: [
    ['basin', 'root', 0, 0, 7, 114, 3],
    ['spout', 'basin', 1, -8, -27, 74, 0, [135, 205]],
    ['fluke', 'spout', 2, 25, -2, 46, 1, [133, 216], 0.27],
    ['wheel', 'root', 3, -28, 32, 32, 2],
    ['axle', 'root', 3, 29, 32, 32, 2],
  ],
  run: [
    hinge('wheel', [0, -0.21], [0.38, 0.19], [0.73, -0.16], [1, -0.21]),
    hinge('axle', [0, 0.16], [0.41, -0.12], [0.79, 0.22], [1, 0.16]),
    hinge('basin', [0, -0.06], [0.49, 0.08], [1, -0.06]),
    heave('basin', [0, 1], [0.25, -3], [0.52, 1], [0.79, -2], [1, 1]),
    hinge('spout', [0, -0.16], [0.22, 0.07], [0.62, 0.16], [1, -0.16]),
    heave('spout', [0, -2], [0.48, 4], [0.79, -4], [1, -2]),
    hinge(
      'fluke',
      [0, -0.41],
      [0.32, 0.49],
      [0.61, -0.39],
      [0.86, 0.27],
      [1, -0.41],
    ),
  ],
  near: [
    across('spout', [0, 0], [0.28, 6, HEAVE], [0.59, -9], [1, -3]),
    heave('spout', [0, 0], [0.37, 15, OVERSHOOT], [0.64, -3], [1, 8]),
    hinge('spout', [0, 0], [0.36, 0.18, SNAP], [0.62, -0.22], [1, 0.09]),
    hinge('fluke', [0, 0], [0.45, -0.54], [0.68, 0.71], [1, 0.43]),
    hinge('basin', [0, 0], [0.39, 0.07], [0.63, -0.06], [1, 0.03]),
  ],
};

const bathtub: PlayerPlan = {
  id: 'bathtub',
  facing: -1,
  cycle: { stride: 126 },
  contact: ['porcelain', -33, 7],
  joints: [
    ['porcelain', 'root', 0, 0, 4, 113, 3],
    ['duck', 'porcelain', 1, -12, -12, 60, 2, [148, 208]],
    ['suds', 'porcelain', 2, -6, -5, 84, 1, [148, 200]],
    ['wheel', 'root', 3, -28, 20, 33, 0, [121, 42]],
    ['castor', 'root', 3, 18, 20, -33, 0, [121, 42]],
  ],
  run: [
    hinge('wheel', [0, -0.08], [0.4, 0.18], [0.71, 0.01], [1, -0.08]),
    hinge('castor', [0, 0.16], [0.47, -0.12], [1, 0.16]),
    hinge('porcelain', [0, -0.04], [0.54, 0.07], [1, -0.04]),
    heave('porcelain', [0, 1], [0.2, -2], [0.48, 1], [0.76, -2], [1, 1]),
    hinge('duck', [0, 0.17], [0.45, -0.23], [0.88, 0.21], [1, 0.17]),
    heave('duck', [0, -1], [0.28, -7], [0.62, 8], [1, -1]),
    across('suds', [0, 0], [0.37, -7], [0.78, 6], [1, 0]),
  ],
  near: [
    across('duck', [0, 0], [0.32, 16, SNAP], [0.65, -10], [1, -6]),
    heave('duck', [0, 0], [0.36, 11, SNAP], [0.55, -7], [0.82, -3], [1, 5]),
    heave('suds', [0, 0], [0.3, -5], [0.73, 6], [1, 3]),
    hinge('suds', [0, 0], [0.31, -0.24], [0.82, 0.19], [1, -0.05]),
    hinge('duck', [0, 0], [0.26, -0.21], [0.68, 0.39], [1, -0.19]),
  ],
};

const pelican: PlayerPlan = {
  id: 'pelican',
  facing: -1,
  cycle: { period: 0.42 },
  contact: ['beak', -21, 13],
  joints: [
    ['down', 'root', 0, 9, -2, 83, 1],
    ['beak', 'down', 1, -17, -13, 70, 3, [205, 184]],
    ['catch', 'beak', 3, -24, 0, 32, 4, [154, 150]],
    ['wing', 'down', 2, -1, 2, 74, 2, [57, 208]],
    ['tip', 'down', 2, -17, -4, -67, 0, [57, 208], 0, FAR_LIMB],
  ],
  run: [
    hinge(
      'wing',
      [0, -0.65],
      [0.28, -0.52, LATE_SWEEP],
      [0.51, 1.04],
      [0.69, 0.84],
      [1, -0.65],
    ),
    hinge(
      'tip',
      [0, 0.51],
      [0.2, 0.68],
      [0.54, -0.94],
      [0.73, -0.29],
      [1, 0.51],
    ),
    heave('down', [0, -7], [0.34, 2], [0.75, -13], [1, -7]),
    hinge('down', [0, 0.12], [0.54, -0.15], [1, 0.12]),
    hinge('beak', [0, -0.23], [0.4, 0.11], [0.73, -0.02], [1, -0.23]),
    hinge('catch', [0, -0.58], [0.36, 0.51], [0.78, -0.66], [1, -0.58]),
  ],
  near: [
    hinge('beak', [0, 0], [0.27, -0.32, SNAP], [0.52, 0.48], [1, 0.09]),
    across('catch', [0, -3], [0.33, -5], [0.57, 5], [0.8, -4], [1, 1]),
    heave('catch', [0, 1], [0.33, 3, SNAP], [0.53, -7], [1, 2]),
    hinge('catch', [0, 0], [0.33, -0.55], [0.74, 0.85], [1, 0.61]),
    heave('down', [0, 0], [0.39, -8], [0.73, 2], [1, -1]),
  ],
};

/** Two bathtubs slosh in opposite directions and a pelican tries to swallow its pilot. */
export const BATHROOM = { whale, bathtub, pelican };
