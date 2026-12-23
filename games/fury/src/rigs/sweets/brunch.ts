import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const hotcakes: PlayerPlan = {
  id: 'hotcakes',
  facing: -1,
  contact: ['stack', -31, 4],
  cycle: { period: 0.39 },
  joints: [
    ['stack', 'root', 0, -1, 3, 87, 2],
    ['cry', 'stack', 1, -9, -2, 57, 4],
    ['pat', 'stack', 3, -6, -21, 38, 3, [143, 84]],
    ['flap', 'stack', 2, 26, 5, 53, 1, [56, 220]],
    ['tip', 'stack', 2, -22, -1, -45, 0, [56, 220]],
  ],
  run: [
    hinge(
      'flap',
      [0, -0.59, LATE_SWEEP],
      [0.37, 0.89],
      [0.64, 0.34],
      [1, -0.59],
    ),
    hinge(
      'tip',
      [0, 0.64, LATE_SWEEP],
      [0.37, -0.47],
      [0.64, -0.18],
      [1, 0.64],
    ),
    heave('stack', [0, -9], [0.29, -5], [0.67, -16], [1, -9]),
    hinge('stack', [0, 0.12], [0.48, -0.08], [1, 0.12]),
    heave('pat', [0, -4], [0.35, -1, SNAP], [0.74, -9], [1, -4]),
    hinge('pat', [0, 0.26], [0.53, -0.18], [1, 0.26]),
  ],
  near: [
    across('pat', [0, -5], [0.49, 13], [1, 11]),
    heave('cry', [0, 0], [0.48, -7], [1, 4]),
    hinge('cry', [0, 0], [0.63, -0.14], [0.89, 0.19], [1, 0.11]),
  ],
};

const dentures: PlayerPlan = {
  id: 'dentures',
  facing: -1,
  contact: ['bite', -32, 5],
  cycle: { period: 0.44 },
  joints: [
    ['bite', 'root', 0, 0, -13, 89, 3],
    ['snap', 'bite', 1, 25, 6, 83, 2, [238, 98]],
    ['brow', 'bite', 2, -6, -17, 58, 4],
    ['little', 'bite', 3, 6, -6, 53, 0, [55, 226]],
    ['big', 'bite', 3, 19, 7, 65, 1, [58, 226]],
  ],
  run: [
    hinge('big', [0, -0.31, HEAVE], [0.29, 0.94], [0.68, -0.17], [1, -0.31]),
    hinge('little', [0, -0.64], [0.24, -0.09], [0.51, -0.91], [1, -0.64]),
    heave('bite', [0, -2], [0.22, 3], [0.71, -7], [1, -2]),
    hinge('bite', [0, 0.04], [0.57, 0.18], [1, 0.04]),
    hinge(
      'snap',
      [0, 0],
      [0.22, -0.35, HEAVE],
      [0.36, 0.02],
      [0.73, -0.22, HEAVE],
      [0.92, 0.03],
      [1, 0],
    ),
    heave('brow', [0, 1], [0.23, -3], [0.38, 1], [0.79, -3], [1, 1]),
  ],
  near: [
    hinge('snap', [0, 0], [0.69, -0.22, HEAVE], [1, 0]),
    hinge('bite', [0, 0], [0.61, 0.17], [1, -0.21]),
    across('brow', [0, 3], [1, -8]),
  ],
};

const octoChef: PlayerPlan = {
  id: 'octochef',
  facing: -1,
  contact: ['legs', -37, 4],
  muzzle: ['tray', 17, -66],
  cycle: { period: 0.61 },
  joints: [
    ['legs', 'root', 0, 4, 10, 95, 3],
    ['bulb', 'legs', 1, 0, -16, -65, 4, [142, 171]],
    ['toque', 'bulb', 2, -6, -36, 37, 5, [144, 230]],
    ['tray', 'legs', 3, -27, 14, -59, 2, [94, 237], -0.28],
    ['dishes', 'legs', 3, 15, 13, 54, 0, [95, 237], 0.3],
  ],
  run: [
    hinge('legs', [0, -0.08], [0.47, 0.09], [1, -0.08]),
    heave('legs', [0, 2], [0.26, -1], [0.53, 2], [0.81, -2], [1, 2]),
    hinge('dishes', [0, -0.12], [0.6, 0.37], [1, -0.12]),
    hinge('tray', [0, 0.1], [0.46, -0.11], [1, 0.1]),
    hinge('bulb', [0, 0.09], [0.35, -0.15], [0.62, 0.17], [1, 0.09]),
    heave('toque', [0, 0], [0.34, -2], [0.57, 3], [0.8, -3], [1, 0]),
  ],
  near: [
    hinge('bulb', [0, 0], [0.53, 0.2], [1, -0.09]),
    across('bulb', [0, 0], [0.75, -5], [1, -3]),
    hinge('toque', [0, 0], [0.73, 0.22, OVERSHOOT], [1, -0.24]),
  ],
  reaction: [
    hinge('tray', [0, 0], [0.61, -0.34, HEAVE], [1, 0.12]),
    heave('tray', [0, 0], [0.47, 4], [1, -11]),
    hinge('dishes', [0, 0], [0.59, -0.26], [1, -0.17]),
    hinge('toque', [0, 0], [0.62, -0.12], [1, 0.14]),
    heave('bulb', [0, 0], [0.64, 6], [1, -2]),
  ],
};

/** Clattering teeth and syrup wings follow a chef with a wrist shot. */
export const BRUNCH = { hotcakes, dentures, octoChef };
