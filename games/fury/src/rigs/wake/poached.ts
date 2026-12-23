import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, tread } from '../players/steps';
import { EARLY_SWEEP, HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const crater: PlayerPlan = {
  id: 'crater',
  facing: -1,
  cycle: { stride: 318 },
  contact: ['yolk', -23, -6],
  crown: ['orbit', 11, -36],
  joints: [
    ['moon', 'root', 0, 1, -1, 104, 1],
    ['yolk', 'root', 1, -20, -10, 68, 2],
    ['orbit', 'root', 3, 1, -8, 133, 0, [144, 163], -0.34],
    ['bacon', 'orbit', 2, 0, 0, 127, 3, [144, 114], 0.235],
  ],
  run: [
    hinge('moon', [0, 0, 'linear'], [1, -2 * Math.PI]),
    hinge('orbit', [0, -0.09], [0.36, 0.08], [0.74, -0.11], [1, -0.09]),
    hinge('yolk', [0, 0.08], [0.31, -0.14], [0.74, 0.19], [1, 0.08]),
    across('yolk', [0, -2], [0.44, 2, HEAVE], [0.67, -4], [1, -2]),
    heave('yolk', [0, 3], [0.49, -4], [0.76, 3], [1, 3]),
  ],
  near: [
    across('yolk', [0, 0], [0.43, 2, OVERSHOOT], [0.79, -4], [1, -2]),
    hinge('yolk', [0, 0], [0.36, 0.17, SNAP], [0.74, -0.21], [1, -0.09]),
    hinge('orbit', [0, 0], [0.46, -0.06], [0.86, 0.01], [1, -0.03]),
  ],
};

const rockette: PlayerPlan = {
  id: 'rockette',
  facing: -1,
  cycle: { period: 0.56 },
  contact: ['shell', -45, 7],
  crown: ['dome', 10, -24],
  joints: [
    ['shell', 'root', 0, -8, 0, 109, 1],
    ['dome', 'shell', 2, -5, -20, 62, 2],
    ['pilot', 'dome', 1, -2, -1, 38, 3],
    ['flare', 'shell', 3, 37, 1, 48, 0, [38, 143]],
  ],
  run: [
    heave('shell', [0, -5], [0.41, 3], [0.78, -11], [1, -5]),
    hinge('shell', [0, -0.16], [0.46, 0.14], [0.87, -0.17], [1, -0.16]),
    hinge('pilot', [0, 0.19], [0.34, -0.18], [0.61, 0.29], [1, 0.19]),
    heave('pilot', [0, 2], [0.31, -2], [0.58, 3], [0.78, -1], [1, 2]),
    hinge(
      'flare',
      [0, 0.22],
      [0.25, -0.26],
      [0.48, 0.33],
      [0.81, -0.19],
      [1, 0.22],
    ),
    across('flare', [0, -2], [0.18, 5], [0.44, -3], [0.66, 6], [1, -2]),
  ],
  near: [
    across('pilot', [0, 0], [0.43, 4, SNAP], [0.68, -3], [1, -2]),
    heave('pilot', [0, 0], [0.4, 3, OVERSHOOT], [0.69, -1], [1, 1]),
    hinge('shell', [0, 0], [0.38, 0.17], [0.78, -0.13], [1, -0.03]),
    heave('shell', [0, 0], [0.39, -9, HEAVE], [0.85, 6], [1, 4]),
    across('flare', [0, 0], [0.38, -8, SNAP], [0.73, 4], [1, 1]),
  ],
};

const toastonaut: PlayerPlan = {
  id: 'toastonaut',
  facing: -1,
  cycle: { stride: 101 },
  contact: ['suit', -34, 9],
  crown: ['helmet', 5, -34],
  joints: [
    ['suit', 'root', 0, 0, 5, 84, 4],
    ['helmet', 'suit', 3, 0, -27, 75, 0],
    ['toast', 'suit', 1, -1, -11, 51, 5, [144, 246]],
    // The slice rocks inside the collar, independently of the cracked dome.
    ['collar', 'suit', 4, 0, -10.5, 45.5, 6, [144, 0]],
    ['lead', 'root', 2, -7, 9, 44, 3, [200, 44], -0.38],
    ['trail', 'root', 2, 9, 9, 44, 2, [200, 44], -0.38, FAR_LIMB],
  ],
  run: [
    ...tread('lead', 'trail', -0.5, -6, 13, 3, -2),
    heave('suit', [0, -3], [0.14, 2], [0.41, -4], [0.66, 2], [1, -3]),
    hinge('suit', [0, 0.1], [0.48, -0.09], [1, 0.1]),
    hinge('helmet', [0, -0.16], [0.32, 0.08], [0.71, -0.2], [1, -0.16]),
    heave('toast', [0, 0], [0.2, 0.4], [0.45, -0.4], [0.71, 0.4], [1, 0]),
    hinge('toast', [0, -0.11], [0.38, 0.17], [0.82, -0.2], [1, -0.11]),
  ],
  near: [
    hinge('helmet', [0, 0], [0.34, 0.13], [0.71, -0.16], [1, -0.1]),
    heave('toast', [0, 0], [0.36, 0.6, OVERSHOOT], [0.66, -0.6], [1, -0.4]),
    hinge('toast', [0, 0], [0.38, -0.13, EARLY_SWEEP], [0.65, 0.23], [1, 0.12]),
    across('toast', [0, 0], [0.49, -1], [1, 1.4]),
  ],
};

/** A poached moon rolls under its bacon belt while its breakfast flees the table. */
export const POACHED = { crater, rockette, toastonaut };
