import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge, reveal } from '../joints';
import type { HeadlinerPlan } from './joints';

/** Madame Baa Brava sings the bell through the cheap seats, then takes a bow. */
export const SINGER: HeadlinerPlan = {
  id: 'brava',
  front: 1,
  joints: [
    ['skirt', 'root', 0, -9, -73, 222, 0],
    ['pearls', 'skirt', 1, 4, -79, 162, 2],
    ['farArm', 'pearls', 4, 39, -15, 115, 1, [95, 194], 0.21],
    ['face', 'pearls', [2, 3], -9, -31, 141, 3, [136, 213]],
    ['sleeve', 'pearls', 4, -46, -6, 123, 4, [99, 195], 1.25],
    ['rose', 'sleeve', 5, 57, -62, 112, 5, [49, 233], -1.04],
  ],
  feed: ['farArm', 74, -72],
  flank: ['skirt', 83, 23],
  period: 1.45,
  wear: [
    hinge('rose', [0, 0.29], [0.34, 0.58], [0.68, 0.12], [1, 0.29]),
    hinge('sleeve', [0, 0.08], [0.57, 0.29], [1, 0.08]),
    hinge('face', [0, -0.07], [0.51, 0.17], [1, -0.07]),
  ],
  idle: [
    hinge('pearls', [0, -0.06], [0.58, 0.07], [1, -0.06]),
    hinge('face', [0, 0.05], [0.48, -0.13], [1, 0.05]),
    hinge('sleeve', [0, 0.08], [0.23, -0.09], [0.56, 0.12], [1, 0.08]),
    hinge('rose', [0, 0], [0.31, 0.22], [0.65, -0.12], [1, 0]),
    heave('skirt', [0, 0], [0.54, 4], [1, 0]),
  ],
  pitch: [
    reveal('face', [0, 2], [0.4, 3], [0.86, 2]),
    hinge(
      'face',
      [0, 0],
      [0.38, -0.28],
      [0.54, -0.06, HEAVE],
      [0.68, 0.28],
      [1, 0],
    ),
    hinge('pearls', [0, 0], [0.47, -0.16], [0.72, 0.12], [1, 0]),
    heave('pearls', [0, 0], [0.55, -14], [0.76, 8], [1, 0]),
    hinge('farArm', [0, 0], [0.39, -0.18], [0.65, -0.39], [0.74, 0.73], [1, 0]),
    hinge('sleeve', [0, 0], [0.48, -0.41], [0.68, 0.72], [1, 0]),
    hinge('rose', [0, 0], [0.43, -0.38], [0.71, 0.46], [1, 0]),
  ],
  charge: [
    hinge(
      'pearls',
      [0, 0],
      [0.27, -0.24],
      [0.32, -0.24],
      [0.68, 0.41],
      [1, 0.53],
    ),
    hinge('face', [0, 0], [0.3, -0.31], [0.72, 0.19], [1, 0.08]),
    hinge('farArm', [0, 0], [0.28, -0.39], [0.61, 1.22], [1, 1.02]),
    hinge('sleeve', [0, 0], [0.24, 0.24], [0.69, 1.45], [1, 0.78]),
    across('skirt', [0, 0], [0.21, 4], [0.63, -13], [1, 0]),
    reveal('face', [0, 2], [0.18, 3], [0.47, 2]),
  ],
  struck: [
    reveal('face', [0, 3], [0.5, 2]),
    hinge('pearls', [0, 0, SNAP], [0.27, -0.32], [0.72, 0.12], [1, 0]),
    heave('face', [0, 0], [0.19, 12], [0.45, -13], [1, 0]),
    hinge('sleeve', [0, 0], [0.31, -0.87], [0.72, 0.12], [1, 0]),
    hinge('rose', [0, 0], [0.39, -1.12], [0.64, 0.28], [1, 0]),
  ],
};
