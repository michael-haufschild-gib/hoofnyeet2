import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge, reveal } from '../joints';
import type { HeadlinerPlan } from '../headliners/joints';
import { stretch } from './shape';

/** The foot pirouettes inside its skate. The monocle never loses sight of Buttercup. */
export const FROSTBITE: HeadlinerPlan = {
  id: 'frostbite',
  front: -1,
  joints: [
    ['blade', 'root', 3, -3, -53, 248, 1],
    ['foot', 'blade', 0, 2, -90, 248, 2],
    ['monocle', 'blade', 1, -4, -135, 138, 4],
    ['ice', 'blade', 2, 2, -71, 139, 5],
    ['tag', 'foot', 4, -90, -42, 97, 3, [164, 43]],
    ['bite', 'foot', [null, 5], -87, 4, 97, 6],
  ],
  feed: ['tag', -14, 62],
  flank: ['blade', -105, 1],
  period: 1.32,
  idle: [
    hinge('tag', [0, -0.2], [0.44, 0.17], [0.76, -0.26], [1, -0.2]),
    hinge(
      'ice',
      [0, 0.09],
      [0.23, -0.12],
      [0.32, 0.03],
      [0.65, -0.06],
      [1, 0.09],
    ),
    heave('monocle', [0, -6], [0.32, 3], [0.57, -4], [1, -6]),
    hinge('foot', [0, -0.03], [0.48, 0.04], [1, -0.03]),
    across('monocle', [0, -5], [0.13, 2], [0.71, 2], [1, -5]),
  ],
  wear: [
    hinge('monocle', [0, -0.17], [0.37, 0.08], [1, -0.17]),
    heave('ice', [0, 7], [0.73, 14], [1, 7]),
    hinge('tag', [0, 0.28], [0.4, 0.04], [1, 0.28]),
    hinge('ice', [0, -0.23], [0.64, -0.04], [1, -0.23]),
  ],
  pitch: [
    hinge(
      'tag',
      [0, 0],
      [0.42, -0.87, HEAVE],
      [0.66, 0.05, SNAP],
      [0.77, 1.08],
      [1, 0],
    ),
    hinge('foot', [0, 0], [0.45, 0.15], [0.65, -0.21], [0.78, 0.17], [1, 0]),
    heave('ice', [0, 0], [0.39, -12], [0.66, 14], [0.8, -7], [1, 0]),
    hinge('ice', [0, 0], [0.43, 0.28], [0.66, -0.27], [1, 0]),
    across('monocle', [0, 0], [0.42, 16], [0.63, -15], [1, 0]),
    heave('monocle', [0, 0], [0.4, 16], [0.69, -14], [1, 0]),
  ],
  charge: [
    stretch(
      'foot',
      'scaleX',
      [0, 1],
      [0.33, 1],
      [0.38, 0.81],
      [0.47, -0.88],
      [0.53, -1],
      [1, -1],
    ),
    hinge('foot', [0, 0], [0.26, 0.29], [0.57, -0.18], [1, -0.06]),
    hinge(
      'blade',
      [0, 0],
      [0.24, -0.16],
      [0.32, -0.16],
      [0.65, 0.18],
      [1, 0.12],
    ),
    heave('blade', [0, 0], [0.25, -10], [0.42, -32], [0.63, -17], [1, -11]),
    hinge('ice', [0, 0], [0.31, 0.16], [0.67, -0.38], [1, -0.2]),
    across('monocle', [0, 0], [0.26, 13], [0.65, -25], [1, -21]),
    hinge('tag', [0, 0], [0.28, -0.61], [0.63, 0.76], [1, 0.38]),
  ],
  struck: [
    reveal('bite', [0, null], [0.04, 5], [0.78, null]),
    hinge('bite', [0, 0], [0.25, 0.27], [0.6, -0.2], [1, 0]),
    heave('bite', [0, 0], [0.46, 0], [0.78, 57], [1, 0]),
    hinge('tag', [0, 0, SNAP], [0.28, 1.87], [0.67, -0.51], [1, 0]),
    heave('monocle', [0, 0, SNAP], [0.29, -44], [0.64, 12], [1, 0]),
    hinge('monocle', [0, 0], [0.37, 0.42], [1, 0]),
    hinge('ice', [0, 0], [0.28, -0.41], [0.58, 0.27], [1, 0]),
    stretch('foot', 'scaleY', [0, 1, SNAP], [0.24, 0.76], [0.51, 1.09], [1, 1]),
  ],
};
