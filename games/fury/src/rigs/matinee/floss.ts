import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge } from '../joints';
import type { HeadlinerPlan } from '../headliners/joints';
import { stretch } from './shape';

/** Father Floss trips over his own tackle and leads with his gold fillings. */
export const FATHER_FLOSS: HeadlinerPlan = {
  id: 'floss',
  front: -1,
  joints: [
    ['cassock', 'root', 0, 8, -74, 162, 1],
    ['molar', 'cassock', 1, -14, -108, 137, 2],
    ['mitre', 'molar', 2, 3, -52, 109, 3, [140, 244]],
    ['reel', 'root', 4, -34, -128, 80, 4, [306, 314]],
    ['drill', 'cassock', 3, 44, -30, 174, 5, [244, 151]],
  ],
  feed: ['reel', -55, -17],
  flank: ['molar', -48, 29],
  period: 0.93,
  idle: [
    hinge('molar', [0, 0.04], [0.29, -0.09], [0.62, 0.11], [1, 0.04]),
    hinge('mitre', [0, -0.09], [0.54, 0.14], [1, -0.09]),
    hinge(
      'drill',
      [0, -0.11],
      [0.26, 0.05],
      [0.38, -0.04],
      [0.68, 0.01],
      [1, -0.11],
    ),
    hinge('reel', [0, 0.14], [0.44, -0.26], [1, 0.14]),
    heave('reel', [0, -6], [0.65, 7], [1, -6]),
  ],
  wear: [
    hinge('mitre', [0, 0.24], [0.47, 0.48], [1, 0.24]),
    across('mitre', [0, 10], [0.7, 2], [1, 10]),
    heave('molar', [0, 6], [0.36, 14], [1, 6]),
    across('drill', [0, 0], [0.21, -8], [0.36, 2], [0.74, -5], [1, 0]),
  ],
  pitch: [
    hinge(
      'drill',
      [0, 0],
      [0.33, -0.13],
      [0.5, 0.53, HEAVE],
      [0.66, -0.05, SNAP],
      [0.76, -0.15],
      [1, 0],
    ),
    across('drill', [0, 0], [0.39, 11], [0.6, -25], [0.77, 9], [1, 0]),
    across('reel', [0, 0], [0.36, 30], [0.58, -12], [0.71, 23], [1, 0]),
    heave('reel', [0, 0], [0.29, 38], [0.43, -10], [0.6, 26], [1, 0]),
    hinge('reel', [0, 0], [0.42, 0.25, HEAVE], [0.69, -0.38], [1, 0]),
    hinge('molar', [0, 0], [0.43, 0.23], [0.64, -0.19], [1, 0]),
    heave('mitre', [0, 0], [0.59, 5], [0.76, -22], [1, 0]),
  ],
  charge: [
    hinge(
      'cassock',
      [0, 0],
      [0.23, 0.18],
      [0.32, 0.18, HEAVE],
      [0.64, -0.98],
      [0.79, -0.9],
      [1, -1.04],
    ),
    heave('cassock', [0, 0], [0.35, -10], [0.54, -26], [0.84, -19], [1, -17]),
    hinge('molar', [0, 0], [0.29, -0.18], [0.71, 0.31], [1, 0.19]),
    hinge('mitre', [0, 0], [0.31, -0.19], [0.67, 0.94], [1, 0.58]),
    hinge('drill', [0, 0], [0.26, -0.27], [0.66, 2.09], [1, 1.99]),
    hinge(
      'reel',
      [0, 0],
      [0.31, -1.84],
      [0.51, -2.83],
      [0.72, -3.68],
      [1, -3.25],
    ),
  ],
  struck: [
    hinge('molar', [0, 0, SNAP], [0.26, 0.46], [0.54, -0.17], [1, 0]),
    heave('molar', [0, 0, SNAP], [0.22, 20], [0.59, -5], [1, 0]),
    stretch('molar', 'scaleX', [0, 1, SNAP], [0.22, 0.77], [0.55, 1.1], [1, 1]),
    hinge('mitre', [0, 0], [0.34, -0.54], [0.7, 0.34], [1, 0]),
    hinge('drill', [0, 0], [0.24, -0.33], [0.59, 0.11], [1, 0]),
    hinge('reel', [0, 0], [0.32, -2.32], [0.52, -2.78], [0.86, 0.18], [1, 0]),
  ],
};
