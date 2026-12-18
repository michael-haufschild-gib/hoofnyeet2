import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge, reveal } from '../joints';
import type { HeadlinerPlan } from './joints';

/** The Lifeguard of Death throws a funeral bouquet, then goes in duck-first. */
export const LIFE_GUARD: HeadlinerPlan = {
  id: 'lifeguard',
  front: 1,
  joints: [
    ['cloak', 'root', 0, -8, -118, 183, 2],
    ['flipper', 'cloak', 4, 16, 43, 84, 1, [65, 38]],
    ['hood', 'cloak', 1, -12, -54, 157, 6, [127, 240]],
    ['blade', 'cloak', 2, 43, -41, 157, 3, [46, 170], 0.03],
    ['buoy', 'cloak', 3, -14, -7, 145, 5, [49, 165], 0.16],
    ['soul', 'hood', [null, 5], 78, -23, 106, 7],
  ],
  feed: ['hood', 85, -17],
  flank: ['buoy', 107, 39],
  period: 1.08,
  wear: [
    hinge('blade', [0, 0.09], [0.72, 0.24], [1, 0.09]),
    hinge('hood', [0, -0.17], [0.47, -0.05], [1, -0.17]),
    hinge('flipper', [0, -0.24], [0.33, -0.12], [0.56, -0.5], [1, -0.24]),
  ],
  idle: [
    heave('cloak', [0, 1], [0.53, -5], [1, 1]),
    hinge('hood', [0, 0.01], [0.34, -0.08], [0.64, 0.08], [1, 0.01]),
    hinge('flipper', [0, 0.07], [0.46, -0.34], [1, 0.07]),
    hinge('blade', [0, 0.1], [0.47, -0.13], [1, 0.1]),
    hinge('buoy', [0, -0.06], [0.67, 0.09], [1, -0.06]),
  ],
  pitch: [
    hinge(
      'hood',
      [0, 0],
      [0.47, -0.34, HEAVE],
      [0.61, 0.16],
      [0.74, -0.17],
      [1, 0],
    ),
    across('hood', [0, 0], [0.39, -9], [0.63, 10], [1, 0]),
    hinge('blade', [0, 0], [0.45, -0.37, HEAVE], [0.72, 0.5], [1, 0]),
    hinge('buoy', [0, 0], [0.4, -0.34], [0.69, 0.21], [1, 0]),
    hinge('flipper', [0, 0], [0.41, 0.37], [0.68, -1], [1, 0]),
  ],
  charge: [
    hinge(
      'cloak',
      [0, 0],
      [0.24, -0.18],
      [0.32, -0.18],
      [0.7, 0.21],
      [1, 0.18],
    ),
    hinge('flipper', [0, 0], [0.24, -0.57], [0.51, 0.62], [1, 0.23]),
    hinge('blade', [0, 0], [0.28, -0.37], [0.68, -0.26], [1, 0.21]),
    hinge('buoy', [0, 0], [0.31, 0.39], [0.66, -0.54], [1, -0.28]),
    across('buoy', [0, 0], [0.28, -19], [0.61, 12], [1, 7]),
    hinge('hood', [0, 0], [0.27, 0.27], [0.56, -0.2], [1, 0.19]),
  ],
  struck: [
    hinge('hood', [0, 0, SNAP], [0.44, -0.41], [0.68, 0.17], [1, 0]),
    hinge('buoy', [0, 0], [0.25, 0.48], [0.61, -0.21], [1, 0]),
    hinge('blade', [0, 0], [0.48, -0.77], [1, 0]),
    reveal('soul', [0, null], [0.09, 5], [0.73, null]),
    across('soul', [0, 0], [0.48, 37], [1, 0]),
    heave('soul', [0, 0], [0.48, -28], [1, 0]),
  ],
};
