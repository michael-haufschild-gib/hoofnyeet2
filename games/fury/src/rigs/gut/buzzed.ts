import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB } from '../players/steps';
import { HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const nurse: PlayerPlan = {
  id: 'nurse',
  facing: -1,
  cycle: { period: 0.33 },
  contact: ['jab', -26, 15],
  joints: [
    ['skirt', 'root', 0, 10, -3, 62, 3],
    ['jab', 'skirt', 1, -22, -17, 84, 4, [201, 152], -0.04],
    ['flit', 'skirt', 2, 1, -8, 67, 2, [60, 226]],
    ['flutter', 'skirt', 2, 0, -12, 58, 1, [60, 226], -0.28, FAR_LIMB],
    ['heels', 'skirt', 3, -7, 12, 46, 0, [143, 46]],
  ],
  run: [
    heave('skirt', [0, -1], [0.23, -6], [0.59, 2], [0.86, -2], [1, -1]),
    hinge('skirt', [0, -0.07], [0.49, 0.09], [1, -0.07]),
    hinge(
      'flit',
      [0, -0.49, LATE_SWEEP],
      [0.31, 0.96],
      [0.56, -0.35],
      [0.81, 0.75],
      [1, -0.49],
    ),
    hinge(
      'flutter',
      [0, 0.48],
      [0.19, -0.23],
      [0.38, 0.67],
      [0.64, -0.28],
      [0.91, 0.57],
      [1, 0.48],
    ),
    hinge('heels', [0, -0.34], [0.38, 0.29], [0.8, -0.54], [1, -0.34]),
    hinge('jab', [0, 0.16], [0.54, -0.17], [1, 0.16]),
  ],
  near: [
    across(
      'jab',
      [0, 1],
      [0.38, 8, HEAVE],
      [0.54, -6],
      [0.74, 4, SNAP],
      [1, -5],
    ),
    hinge(
      'jab',
      [0, 0],
      [0.32, 0.43, HEAVE],
      [0.54, -0.18],
      [0.76, 0.21],
      [1, -0.13],
    ),
    hinge('heels', [0, 0], [0.4, 0.43], [0.71, -0.64], [1, -0.39]),
    heave('skirt', [0, 0], [0.36, -7], [0.61, 3], [0.77, -4], [1, 4]),
  ],
};

const glutton: PlayerPlan = {
  id: 'glutton',
  facing: -1,
  cycle: { period: 0.45 },
  contact: ['sack', -35, 1],
  joints: [
    ['sack', 'root', 0, 7, -8, 86, 3],
    ['feed', 'sack', 1, -25, -18, 70, 4, [190, 120]],
    ['flick', 'sack', 2, -6, -22, 52, 2, [46, 228]],
    ['beat', 'sack', 2, -8, -22, 46, 1, [46, 228], -0.43, FAR_LIMB],
    ['pumps', 'sack', 3, 17, 20, 42, 0, [151, 59], -0.15],
  ],
  run: [
    heave('sack', [0, 0], [0.21, -5], [0.49, -2], [0.72, -9], [1, 0]),
    hinge('sack', [0, 0.11], [0.32, -0.15], [0.79, 0.16], [1, 0.11]),
    hinge(
      'flick',
      [0, -0.64],
      [0.24, 0.68],
      [0.53, -0.77],
      [0.68, 0.59],
      [0.85, 0.43],
      [1, -0.64],
    ),
    hinge(
      'beat',
      [0, -0.37],
      [0.33, 0.66],
      [0.59, -0.52],
      [0.77, 0.74],
      [1, -0.37],
    ),
    hinge(
      'feed',
      [0, 0.07],
      [0.31, -0.31],
      [0.6, 0.28],
      [0.86, -0.09],
      [1, 0.07],
    ),
    hinge('pumps', [0, -0.57], [0.31, 0.08], [0.68, -0.72], [1, -0.57]),
  ],
  near: [
    hinge('feed', [0, 0], [0.38, 0.51, OVERSHOOT], [0.6, -0.28], [1, -0.11]),
    across('feed', [0, 0], [0.4, 7], [0.68, -3], [1, -1]),
    heave('feed', [0, 0], [0.31, -4], [0.67, 11], [1, 7]),
    hinge('pumps', [0, 0], [0.39, -0.53], [0.71, 0.36], [1, -0.25]),
  ],
};

const tapeworm: PlayerPlan = {
  id: 'tapeworm',
  facing: -1,
  cycle: { period: 0.59 },
  contact: ['coil', -31, 14],
  muzzle: ['tentacle', 56, -10],
  joints: [
    ['coil', 'root', 0, 4, 19, 78, 1],
    ['ruff', 'coil', 3, 3, -14, 64, 2],
    ['queen', 'ruff', 1, 9, -4, 75, 3, [211, 252]],
    ['tentacle', 'ruff', 2, -21, -9, -80, 4, [89, 121], 0.1],
  ],
  run: [
    hinge('coil', [0, 0.05], [0.45, -0.06], [1, 0.05]),
    across('coil', [0, 1], [0.37, -3], [0.81, 3], [1, 1]),
    across('ruff', [0, 0], [0.37, 4], [0.76, -3], [1, 0]),
    heave('ruff', [0, 0], [0.28, 4], [0.62, -3], [1, 0]),
    hinge('queen', [0, 0.09], [0.42, -0.12], [0.79, 0.15], [1, 0.09]),
    hinge('tentacle', [0, -0.09], [0.41, 0.11], [0.87, -0.12], [1, -0.09]),
  ],
  near: [
    hinge('queen', [0, 0], [0.27, 0.06], [0.68, -0.22], [1, -0.11]),
    heave('queen', [0, 0], [0.33, -2], [0.59, 6, SNAP], [1, -6]),
    hinge('tentacle', [0, 0], [0.44, 0.14], [0.69, -0.31], [1, -0.2]),
    across('ruff', [0, 0], [0.37, 2], [1, -3]),
  ],
  reaction: [
    hinge('tentacle', [0, 0], [0.53, -0.5], [0.71, -0.43, HEAVE], [1, 0.17]),
    across('tentacle', [0, 0], [0.46, 6], [0.69, 5, HEAVE], [1, -2]),
    heave('tentacle', [0, 0], [0.55, 2, HEAVE], [1, 0]),
    across('ruff', [0, 0], [0.68, 0, HEAVE], [1, -6]),
    hinge('queen', [0, 0], [0.67, 0.18], [1, -0.09]),
    across('queen', [0, 0], [0.59, 7, HEAVE], [1, 6]),
    heave('queen', [0, 0], [0.64, 7, SNAP], [1, -3]),
  ],
};

/** A double jab, a mosquito too full to flap and a queen serving teeth off her sceptre. */
export const BUZZED = { nurse, glutton, tapeworm };
