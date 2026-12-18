import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge } from '../joints';
import type { HeadlinerPlan } from './joints';

/** The skull drops its bloomers and fires a wedge through the port udder. */
export const MOTHERSHIP: HeadlinerPlan = {
  id: 'mothership',
  front: -1,
  joints: [
    ['saucer', 'root', 0, 0, -182, 241, 6],
    ['pilot', 'saucer', 1, -12, -64, 132, 4],
    ['stick', 'saucer', 4, 45, -28, 94, 3, [125, 252], 0.1],
    ['pump', 'saucer', 3, -2, 40, 82, 0, [143, 38]],
    ['udder', 'pump', 2, -12, 60, 129, 2, [148, 114]],
    ['pants', 'saucer', 5, 31, 69, 125, 1],
  ],
  feed: ['udder', -49, 24],
  flank: ['udder', -57, 26],
  period: 1.31,
  wear: [
    heave('pants', [0, 19], [0.41, 27], [1, 19]),
    hinge('pants', [0, 0.34], [0.57, -0.52], [1, 0.34]),
    hinge('pilot', [0, -0.04], [0.21, 0.24], [0.66, 0.06], [1, -0.04]),
  ],
  idle: [
    heave('saucer', [0, 4], [0.47, -5], [1, 4]),
    hinge('saucer', [0, -0.07], [0.57, 0.09], [1, -0.07]),
    hinge('stick', [0, 0], [0.34, -0.22], [0.68, 0.14], [1, 0]),
    hinge('pump', [0, -0.14], [0.49, 0.14], [1, -0.14]),
    hinge('pilot', [0, 0.01], [0.3, -0.08], [0.74, 0.12], [1, 0.01]),
    heave('pants', [0, 0], [0.63, 7], [1, 0]),
  ],
  pitch: [
    heave('pilot', [0, 0], [0.35, -17], [0.66, 17], [0.76, -14], [1, 0]),
    hinge('stick', [0, 0], [0.46, 0.85, HEAVE], [0.63, -0.8], [1, 0]),
    hinge('saucer', [0, 0], [0.42, -0.1], [0.71, 0.14], [1, 0]),
    hinge('pump', [0, 0], [0.45, -0.3], [0.62, 0.13], [0.75, -0.5], [1, 0]),
    heave('udder', [0, 0], [0.44, -33, HEAVE], [0.59, 6], [0.72, -20], [1, 0]),
    heave('pants', [0, 0], [0.43, -24], [0.7, 12], [1, 0]),
  ],
  charge: [
    hinge(
      'saucer',
      [0, 0],
      [0.24, 0.21],
      [0.32, 0.21],
      [0.71, -0.09],
      [1, -0.07],
    ),
    heave('saucer', [0, 0], [0.27, -35], [0.66, 1], [1, 5]),
    hinge('pump', [0, 0], [0.32, -0.56], [0.56, 0.51], [1, 0.11]),
    hinge('udder', [0, 0], [0.24, -0.1], [0.68, 0.21], [1, 0.16]),
    hinge('stick', [0, 0], [0.32, 0.62], [0.91, -0.16], [1, -0.06]),
    across('pilot', [0, 0], [0.28, 12], [0.51, -14], [1, -6]),
  ],
  struck: [
    heave('pilot', [0, 0, SNAP], [0.24, -54], [0.68, 24], [1, 0]),
    hinge('pilot', [0, 0], [0.29, 0.54], [0.65, -0.12], [1, 0]),
    hinge('pump', [0, 0], [0.27, -0.69], [0.72, 0.27], [1, 0]),
    hinge('pants', [0, 0], [0.38, -0.67], [1, 0]),
    heave('pants', [0, 0], [0.37, 35], [1, 0]),
    hinge('stick', [0, 0], [0.33, -0.96], [0.7, 0.57], [1, 0]),
  ],
};
