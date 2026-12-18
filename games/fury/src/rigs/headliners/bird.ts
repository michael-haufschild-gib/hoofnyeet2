import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge, reveal } from '../joints';
import type { HeadlinerPlan } from './joints';

/** The Early Bird rings the hind bells of doom, with an emergency spare. */
export const ALARM: HeadlinerPlan = {
  id: 'early-bird',
  front: 1,
  joints: [
    ['clock', 'root', 0, -13, -151, 146, 1],
    ['far', 'clock', 2, -28, 3, -136, 0, [64, 152], -0.04],
    ['wing', 'clock', 2, 54, 9, 124, 2, [64, 152], 0.09],
    ['beak', 'clock', 1, 26, -33, 132, 4, [138, 225]],
    ['bells', 'clock', 4, 16, 84, 174, 3],
    ['hammer', 'clock', 5, 7, 17, 110, 5, [30, 252], 0.69],
    ['spare', 'beak', [null, 3], 1, -69, 113, 6],
  ],
  feed: ['bells', 54, -23],
  flank: ['bells', 72, 10],
  period: 0.83,
  wear: [
    hinge('wing', [0, 0.14], [0.49, 0.68], [1, 0.14]),
    hinge('beak', [0, 0.24], [0.43, -0.06], [1, 0.24]),
    hinge('hammer', [0, -0.14], [0.32, 0.17], [0.75, 0.02], [1, -0.14]),
  ],
  idle: [
    hinge(
      'wing',
      [0, 0.39],
      [0.24, -0.57],
      [0.52, 0.38],
      [0.77, -0.43],
      [1, 0.39],
    ),
    hinge(
      'far',
      [0, -0.38],
      [0.26, 0.65],
      [0.52, -0.42],
      [0.8, 0.47],
      [1, -0.38],
    ),
    heave('clock', [0, -5], [0.5, 2], [1, -5]),
    hinge('beak', [0, -0.08], [0.5, 0.1], [1, -0.08]),
    hinge('bells', [0, 0.14], [0.5, -0.14], [1, 0.14]),
  ],
  pitch: [
    hinge(
      'hammer',
      [0, 0],
      [0.44, -0.47, HEAVE],
      [0.62, 0.71, SNAP],
      [0.79, -0.21],
      [1, 0],
    ),
    hinge('bells', [0, 0], [0.4, -0.19], [0.65, 0.21], [0.74, -0.31], [1, 0]),
    heave('bells', [0, 0], [0.36, -17], [0.68, 4], [1, 0]),
    hinge('beak', [0, 0], [0.5, -0.36], [0.7, 0.32], [1, 0]),
    across('beak', [0, 0], [0.53, -9], [0.76, 13], [1, 0]),
  ],
  charge: [
    hinge(
      'clock',
      [0, 0],
      [0.26, -0.27],
      [0.32, -0.27],
      [0.63, 0.21],
      [1, 0.11],
    ),
    hinge('wing', [0, 0], [0.23, -0.83], [0.7, 0.41], [1, -0.08]),
    hinge('far', [0, 0], [0.27, 0.48], [0.73, 0.16], [1, 0.06]),
    hinge('hammer', [0, 0], [0.31, -0.29], [0.74, 0.16], [1, 0.51]),
    across('bells', [0, 0], [0.25, -20], [0.68, 25], [1, 14]),
    across('beak', [0, 0], [0.35, -14], [0.7, 13], [1, 16]),
  ],
  struck: [
    hinge('beak', [0, 0, SNAP], [0.27, -0.36], [0.61, 0.23], [1, 0]),
    hinge('hammer', [0, 0], [0.37, -1.36], [1, 0]),
    hinge('bells', [0, 0], [0.24, -0.42], [0.6, 0.38], [1, 0]),
    reveal('spare', [0, null], [0.12, 3], [0.75, null]),
    heave('spare', [0, -34], [0.28, 11], [0.56, 0], [1, -47]),
  ],
};
