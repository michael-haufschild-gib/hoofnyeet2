import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge } from '../joints';
import type { HeadlinerPlan } from './joints';

/** Two rows of candy fangs and a little wind-up set stealing their lunch. */
export const SWEET_TOOTH: HeadlinerPlan = {
  id: 'jawbreaker',
  front: -1,
  joints: [
    ['lower', 'root', 1, 83, -76, 220, 4, [244, 144], -0.08],
    ['tongue', 'lower', 2, -34, -45, 166, 1, [247, 131]],
    ['false', 'tongue', 5, -65, -7, 78, 3],
    ['upper', 'root', 0, 83, -157, 230, 5, [244, 144], -0.04],
    ['leftEye', 'upper', 3, -137, -76, 112, 6],
    ['rightEye', 'upper', 4, -37, -75, 115, 7],
  ],
  feed: ['tongue', -89, -19],
  flank: ['lower', -170, 2],
  period: 0.68,
  wear: [
    across('tongue', [0, -11], [0.64, -16], [1, -11]),
    hinge('tongue', [0, -0.04], [0.4, -0.14], [1, -0.04]),
    heave('leftEye', [0, 3], [0.49, 15], [1, 3]),
  ],
  idle: [
    hinge('upper', [0, 0], [0.35, 0.07], [0.61, -0.04], [1, 0]),
    hinge('lower', [0, -0.04], [0.41, 0.02], [0.8, -0.01], [1, -0.04]),
    across('tongue', [0, 9], [0.34, -15], [0.73, -8], [1, 9]),
    hinge('false', [0, -0.08], [0.27, 0.09], [0.63, -0.13], [1, -0.08]),
    hinge('leftEye', [0, 0.04], [0.56, -0.12], [1, 0.04]),
    heave('rightEye', [0, 0], [0.47, -4], [1, 0]),
  ],
  pitch: [
    hinge(
      'upper',
      [0, 0],
      [0.4, 0.21, HEAVE],
      [0.62, 0.05],
      [0.71, -0.14],
      [1, 0],
    ),
    hinge('lower', [0, 0], [0.45, -0.1], [0.68, 0.07], [1, 0]),
    across('tongue', [0, 0], [0.34, 24], [0.65, -9], [0.76, -36], [1, 0]),
    hinge('tongue', [0, 0], [0.48, -0.15, HEAVE], [0.69, 0.21], [1, 0]),
    across('leftEye', [0, 0], [0.5, -3], [0.75, -12], [1, 0]),
    heave('rightEye', [0, 0], [0.43, 10], [0.74, -7], [1, 0]),
  ],
  charge: [
    hinge(
      'upper',
      [0, 0],
      [0.24, 0.26],
      [0.48, 0.25],
      [0.83, 0.08],
      [1, -0.07],
    ),
    hinge('lower', [0, 0], [0.26, -0.15], [0.66, -0.05], [1, 0.08]),
    across('tongue', [0, 0], [0.3, 29], [0.62, -30], [0.82, -12], [1, 18]),
    hinge('false', [0, 0], [0.28, -0.4], [0.65, 0.34], [1, -0.15]),
    hinge('rightEye', [0, 0], [0.31, 0.19], [1, -0.16]),
  ],
  struck: [
    across('tongue', [0, 0, SNAP], [0.35, 14], [0.65, -39], [1, 0]),
    hinge('upper', [0, 0], [0.17, 0.28], [0.49, -0.1], [1, 0]),
    heave('leftEye', [0, 0, SNAP], [0.32, -25], [0.65, 8], [1, 0]),
    hinge('rightEye', [0, 0, SNAP], [0.34, -0.65], [1, 0]),
    hinge('false', [0, 0], [0.4, 0.74], [0.68, -0.4], [1, 0]),
    across('false', [0, 0], [0.25, -50], [0.56, 19], [1, 0]),
  ],
};
