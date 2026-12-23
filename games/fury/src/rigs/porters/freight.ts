import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const spareShell: PlayerPlan = {
  id: 'spareshell',
  facing: -1,
  cycle: { period: 0.48 },
  contact: ['shell', -33, 1],
  crown: ['yolk', 2, -43],
  joints: [
    ['shell', 'root', 0, 0, 9, 98, 2],
    ['yolk', 'shell', 1, -5, -30, 72, 1],
    ['shard', 'shell', 2, 25, -6, 48, 3, [127, 230], 0.54],
    ['drip', 'shell', 3, -15, 0, 41, 4, [136, 43]],
  ],
  run: [
    hinge('shell', [0, 0.02], [0.56, -0.04], [1, 0.02]),
    across('yolk', [0, 2], [0.35, -6], [0.73, 6], [1, 2]),
    heave('yolk', [0, 3], [0.39, -11], [0.71, -7, HEAVE], [0.89, 5], [1, 3]),
    hinge('yolk', [0, -0.23], [0.36, 0.35], [0.82, -0.33], [1, -0.23]),
    hinge('shard', [0, -0.43], [0.41, 0.34], [0.76, -0.54], [1, -0.43]),
    heave('shard', [0, 0], [0.35, -7], [0.66, 3], [1, 0]),
    hinge('drip', [0, 0.21], [0.42, -0.47], [0.78, 0.39], [1, 0.21]),
  ],
  near: [
    hinge('yolk', [0, 0], [0.41, -0.24], [1, 0.09]),
    hinge('shard', [0, 0], [0.4, -0.37, SNAP], [0.61, 0.46], [1, 0.12]),
    across('drip', [0, 0], [0.52, -10], [1, 1]),
  ],
};

const eggParcel: PlayerPlan = {
  id: 'eggparcel',
  facing: -1,
  cycle: { period: 0.44 },
  contact: ['box', -36, 1],
  crown: ['box', -6, -44],
  joints: [
    ['box', 'root', 0, 0, 0, 91, 1],
    ['rooster', 'box', 1, 5, 1, 60, 3, [166, 158]],
    ['wing', 'box', 2, 22, 5, 60, 0, [74, 204], -0.2],
    ['wax', 'box', 3, -25, 17, 31, 2, [142, 96]],
  ],
  run: [
    hinge('box', [0, -0.02], [0.49, 0.07], [1, -0.02]),
    across('rooster', [0, 2], [0.28, -5], [0.68, 6, HEAVE], [0.86, -9], [1, 2]),
    hinge('rooster', [0, 0.08], [0.33, -0.29], [0.72, 0.23], [1, 0.08]),
    heave('rooster', [0, 3], [0.4, -7], [0.61, 1], [0.84, -2], [1, 3]),
    hinge(
      'wing',
      [0, -0.19, LATE_SWEEP],
      [0.31, 1.02],
      [0.57, -0.65],
      [0.82, 0.76],
      [1, -0.19],
    ),
    hinge('wax', [0, 0.33], [0.38, -0.48], [0.74, 0.24], [1, 0.33]),
  ],
  near: [
    across('rooster', [0, 5], [0.53, 9, SNAP], [0.71, -8], [1, -1]),
    hinge('wing', [0, 0], [0.41, -0.31], [1, 0.03]),
    hinge('wax', [0, 0], [0.45, 0.64], [1, -0.29]),
  ],
};

const falsePancake: PlayerPlan = {
  id: 'falsepancake',
  facing: -1,
  cycle: { period: 0.53 },
  contact: ['stack', -34, 7],
  crown: ['stack', 1, -42],
  joints: [
    ['stack', 'root', 0, 0, 2, 96, 1],
    ['bite', 'stack', 1, -4, -8, 88, 4],
    ['plate', 'stack', 2, -4, 12, 83, 2],
    ['tongue', 'stack', 3, 1, 0, 53, 3, [211, 78]],
  ],
  run: [
    hinge('stack', [0, 0.02], [0.47, -0.04], [1, 0.02]),
    hinge('bite', [0, -0.11], [0.48, 0.31, HEAVE], [0.75, -0.15], [1, -0.11]),
    heave('bite', [0, 3], [0.27, -8], [0.58, -11, HEAVE], [0.76, 4], [1, 3]),
    hinge('plate', [0, 0.07], [0.36, -0.19], [0.77, 0.16], [1, 0.07]),
    heave('plate', [0, -1], [0.46, 5], [0.83, -2], [1, -1]),
    across('tongue', [0, 4], [0.32, -6], [0.59, -14, SNAP], [0.76, 9], [1, 4]),
    heave('tongue', [0, -13], [0.31, -2], [0.52, 4], [0.75, -16], [1, -13]),
    hinge('tongue', [0, 0.21], [0.34, -0.31], [0.58, 0.44], [1, 0.21]),
  ],
  near: [
    across('bite', [0, -2], [0.34, 6, OVERSHOOT], [0.61, -6], [1, 1]),
    hinge('plate', [0, 0], [0.41, -0.21], [1, -0.04]),
    hinge('tongue', [0, 0], [0.56, 0.24], [1, 0.05]),
  ],
};

/** A yolk shedding its shell, a first-class delivery and a stack breaking in its dentures. */
export const FREIGHT = { spareShell, eggParcel, falsePancake };
