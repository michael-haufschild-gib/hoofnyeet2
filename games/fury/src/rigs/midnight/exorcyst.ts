import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge, reveal } from '../joints';
import type { HeadlinerPlan } from '../headliners/joints';

/** The Exorcyst pinches a ghost out of the bellows. A kick bottles the bishop in his own holy water. */
export const EXORCYST: HeadlinerPlan = {
  id: 'exorcyst',
  front: -1,
  joints: [
    ['bellows', 'root', 0, 19, -92, 194, 1],
    ['bishop', 'bellows', 1, 16, -69, 181, 2, [151, 245]],
    ['horn', 'bishop', 2, -42, -30, 117, 3, [243, 173], -0.25],
    ['clutch', 'bellows', 3, 20, -6, 157, 4, [239, 143], -0.15],
    ['reach', 'bellows', 3, 53, -12, -109, 0, [239, 143], -0.85],
    ['bottle', 'bellows', [null, 4], 3, -63, 133, 5, [143, 249]],
  ],
  feed: ['horn', -91, -10],
  flank: ['clutch', -117, 19],
  period: 1.17,
  wear: [
    hinge('bishop', [0, -0.09], [0.36, 0.1], [0.74, -0.11], [1, -0.09]),
    hinge('reach', [0, 0.17], [0.39, 0.64], [0.68, 0.24], [1, 0.17]),
    heave('bishop', [0, 1], [0.52, 9], [1, 1]),
    across('horn', [0, -5], [0.51, 6], [1, -5]),
  ],
  idle: [
    heave('bellows', [0, -2], [0.42, 2], [0.64, -4], [1, -2]),
    heave('bishop', [0, 3], [0.5, -11], [0.75, 7], [1, 3]),
    hinge('horn', [0, -0.06], [0.43, 0.09], [0.76, -0.12], [1, -0.06]),
    hinge('clutch', [0, -0.05], [0.53, 0.04], [1, -0.05]),
    hinge('reach', [0, 0.16], [0.29, -0.14], [0.7, -0.02], [1, 0.16]),
  ],
  pitch: [
    across('bishop', [0, 0], [0.43, 19], [0.65, 0], [0.77, 9], [1, 0]),
    hinge('reach', [0, 0], [0.42, 0.79], [0.62, -0.97], [0.74, 0.55], [1, 0]),
    across(
      'clutch',
      [0, 0],
      [0.41, -16, HEAVE],
      [0.58, 43],
      [0.75, -20],
      [1, 0],
    ),
    hinge('clutch', [0, 0], [0.4, -0.26], [0.61, 0.53], [0.73, -0.18], [1, 0]),
    heave('bishop', [0, 0], [0.43, -11, HEAVE], [0.65, -2], [0.74, 24], [1, 0]),
    hinge('bishop', [0, 0], [0.37, 0.41], [0.65, 0.02], [0.73, 0.29], [1, 0]),
    across('horn', [0, 0], [0.41, 24], [0.65, 8], [0.71, -13], [1, 0]),
    hinge('horn', [0, 0], [0.4, -0.37], [0.64, 0.12], [0.74, -0.27], [1, 0]),
  ],
  charge: [
    hinge(
      'bishop',
      [0, 0],
      [0.23, 0.27],
      [0.32, 0.27],
      [0.62, -0.23],
      [1, 0.04],
    ),
    heave('bishop', [0, 0], [0.29, 24], [0.58, -9], [1, 3]),
    hinge('horn', [0, 0], [0.27, 0.53], [0.66, 0.16], [1, -0.07]),
    across('clutch', [0, 0], [0.29, 42, SNAP], [0.6, -26], [1, -18]),
    hinge('clutch', [0, 0], [0.3, -0.45], [0.56, 0.16], [1, 0.07]),
    hinge('reach', [0, 0], [0.28, -1.21], [0.68, 0.84], [1, 0.6]),
  ],
  struck: [
    heave('bishop', [0, 0, SNAP], [0.16, 74], [0.68, 63], [0.82, -19], [1, 0]),
    across('horn', [0, 0, SNAP], [0.18, 59], [0.7, 69], [0.87, -11], [1, 0]),
    reveal('bishop', [0, 1], [0.13, null], [0.76, 1]),
    reveal('horn', [0, 2], [0.13, null], [0.76, 2]),
    reveal('bottle', [0, null], [0.12, 4], [0.79, null]),
    heave('bottle', [0, 54, SNAP], [0.34, -17], [0.64, -3], [0.8, 58], [1, 0]),
    hinge(
      'bottle',
      [0, 0.21],
      [0.33, -0.4],
      [0.55, 0.34],
      [0.71, -0.09],
      [1, 0],
    ),
    hinge('clutch', [0, 0], [0.26, -0.22], [0.51, 1.31], [1, 0]),
    hinge('reach', [0, 0], [0.36, -1.18], [0.56, -1.43], [1, 0]),
  ],
};
