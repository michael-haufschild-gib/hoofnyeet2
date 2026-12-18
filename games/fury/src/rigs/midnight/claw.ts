import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge } from '../joints';
import type { HeadlinerPlan } from '../headliners/joints';

/** The Clawful Truth dumps prizes down a brass slide and winches its own trousers up by the belt. */
export const CLAWFUL_TRUTH: HeadlinerPlan = {
  id: 'clawful-truth',
  front: -1,
  joints: [
    ['booth', 'root', 0, 12, -72, 229, 0],
    ['magpie', 'booth', 1, -31, -49, 142, 2, [159, 242]],
    ['grip', 'magpie', 2, -38, -11, 120, 5, [245, 139]],
    ['pants', 'booth', 4, -6, -21, 122, 3, [133, 61]],
    ['chute', 'booth', 3, 21, -38, 144, 4, [243, 80], 0.15],
  ],
  feed: ['chute', -106, 51],
  flank: ['chute', -112, 75],
  period: 0.88,
  wear: [
    hinge('pants', [0, 0.19], [0.36, -0.14], [1, 0.19]),
    heave('pants', [0, 5], [0.5, 9], [1, 5]),
    hinge('magpie', [0, 0.12], [0.61, -0.1], [1, 0.12]),
    hinge('grip', [0, -0.07], [0.4, -0.2], [1, -0.07]),
  ],
  idle: [
    heave('booth', [0, -1], [0.42, 2], [1, -1]),
    hinge('magpie', [0, -0.05], [0.36, 0.04], [0.67, -0.14], [1, -0.05]),
    hinge('grip', [0, -0.1], [0.23, 0.13], [0.43, -0.08], [1, -0.1]),
    heave('pants', [0, -2], [0.54, 2], [1, -2]),
    hinge('chute', [0, -0.02], [0.53, 0.02], [1, -0.02]),
  ],
  pitch: [
    hinge(
      'magpie',
      [0, 0],
      [0.39, 0.21, HEAVE],
      [0.61, -0.36],
      [0.78, 0.13],
      [1, 0],
    ),
    hinge('grip', [0, 0], [0.43, 0.32], [0.59, -0.49], [0.73, 0.41], [1, 0]),
    heave('magpie', [0, 0], [0.41, -8], [0.62, 19], [1, 0]),
    across('chute', [0, 0], [0.45, 38, HEAVE], [0.63, -3], [0.72, -18], [1, 0]),
    heave('chute', [0, 0], [0.45, -25], [0.62, 4], [0.72, -15], [1, 0]),
    hinge('chute', [0, 0], [0.38, 0.24], [0.64, -0.02], [0.72, 0.27], [1, 0]),
    heave('pants', [0, 0], [0.46, -16], [0.68, 3], [1, 0]),
  ],
  charge: [
    hinge('booth', [0, 0], [0.28, 0.1], [0.68, -0.07], [1, 0]),
    hinge('grip', [0, 0], [0.3, 0.84], [0.63, 0.35], [1, 0.36]),
    across('magpie', [0, 0], [0.26, 18], [0.64, -9], [1, -3]),
    across(
      'chute',
      [0, 0],
      [0.24, 42],
      [0.32, 42, SNAP],
      [0.56, -21],
      [1, -13],
    ),
    hinge('chute', [0, 0], [0.24, 0.56], [0.33, 0.56], [0.59, 0.12], [1, 0.06]),
    heave('pants', [0, 0], [0.32, -16], [0.68, 0], [0.86, -8], [1, 0]),
  ],
  struck: [
    hinge('grip', [0, 0], [0.09, -0.86], [0.34, 0.73], [0.63, 0.27], [1, 0]),
    hinge('magpie', [0, 0, SNAP], [0.3, 0.36], [0.72, -0.26], [1, 0]),
    across('pants', [0, 0], [0.1, -53], [0.31, -69], [0.56, -53], [1, 0]),
    heave(
      'pants',
      [0, 0],
      [0.09, -22, SNAP],
      [0.34, -154],
      [0.6, -129, HEAVE],
      [0.82, 3],
      [1, 0],
    ),
    hinge('pants', [0, 0], [0.16, 0.36], [0.42, -0.4], [0.63, 0.36], [1, 0]),
    across('chute', [0, 0, SNAP], [0.21, 54], [0.62, -19], [1, 0]),
    hinge('chute', [0, 0], [0.28, -0.29], [0.7, 0.23], [1, 0]),
  ],
};
