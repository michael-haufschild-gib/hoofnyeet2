import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { springboard } from '../players/steps';
import { EARLY_SWEEP, HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const cloche: PlayerPlan = {
  id: 'cloche',
  facing: -1,
  contact: ['bird', -34, -5],
  cycle: { stride: 152 },
  joints: [
    ['plate', 'root', 1, 0, 29, 113, 3, [144, 138]],
    ['bird', 'plate', 3, -6, -19, 91, 1],
    ['eyes', 'bird', 2, -11, -1, 39, 2],
    ['lid', 'plate', 0, 38, -4, 109, 4, [246, 222]],
  ],
  run: [
    springboard(8),
    hinge('plate', [0, 0], [0.47, 0.13], [0.71, -0.08], [1, 0]),
    hinge(
      'lid',
      [0, 0],
      [0.11, 0.01, EARLY_SWEEP],
      [0.39, 0.72, LATE_SWEEP],
      [0.79, -0.04],
      [1, 0],
    ),
    heave('bird', [0, 2], [0.44, -20], [0.73, 3], [1, 2]),
    hinge('bird', [0, 0.26], [0.39, -0.21], [0.69, -0.06], [1, 0.26]),
    heave('eyes', [0, 4], [0.39, -6], [0.76, 6], [1, 4]),
    across('eyes', [0, -2], [0.38, -6], [0.62, 8], [1, -2]),
  ],
  near: [
    hinge(
      'lid',
      [0, 0],
      [0.48, 0.25, LATE_SWEEP],
      [0.59, -0.01, EARLY_SWEEP],
      [1, 0.43],
    ),
    across('bird', [0, 0], [0.53, 3], [1, -9]),
    hinge('eyes', [0, 0], [0.62, 0.24], [1, -0.22]),
  ],
};

const grinder: PlayerPlan = {
  id: 'grinder',
  facing: -1,
  contact: ['links', -30, 19],
  cycle: { stride: 145 },
  joints: [
    ['mill', 'root', 0, 10, 8, 90, 2],
    ['toque', 'mill', 4, 17.5, -25, 31, 3, [132, 258], -0.12],
    // The front of the funnel stays registered to the 90-unit mill as the hat sinks into it.
    ['rim', 'mill', 5, 17.5, -34.375, 42.5, 4, [144, 0]],
    ['handle', 'mill', 2, 21, 0, 46, 5, [45, 108]],
    ['links', 'mill', 3, -35, -1, 49, 6, [238, 98], 0.21],
  ],
  run: [
    hinge('handle', [0, 0, 'linear'], [1, Math.PI * 2]),
    hinge('toque', [0, 0.21], [0.42, -0.24], [0.79, 0.15], [1, 0.21]),
    heave(
      'toque',
      [0, -6],
      [0.25, -3, LATE_SWEEP],
      [0.62, 9, EARLY_SWEEP],
      [1, -6],
    ),
    hinge('links', [0, 0.25], [0.26, -0.44], [0.63, 0.61], [1, 0.25]),
    across('links', [0, 6], [0.42, 5, SNAP], [0.68, -2], [1, 6]),
    heave('mill', [0, 0], [0.39, -2], [0.57, 1], [1, 0]),
  ],
  near: [
    across('mill', [0, 0], [0.58, 1, SNAP], [0.85, 8], [1, 4]),
    heave('toque', [0, 0], [0.59, -3], [1, 4]),
    across('links', [0, 1], [0.47, -3], [1, 0]),
    hinge('links', [0, 0], [0.51, 0.17], [1, 0.59]),
  ],
};

const platter: PlayerPlan = {
  id: 'platter',
  facing: -1,
  contact: ['bite', -27, 16],
  cycle: { stride: 116 },
  joints: [
    ['tray', 'root', 0, 0, 20, 105, 1],
    ['bite', 'tray', 3, -9, -24, 72, 2],
    ['lid', 'bite', 1, 0, -18, 98, 3],
    ['squint', 'lid', 2, -5, 7, 72, 4],
  ],
  run: [
    springboard(11),
    hinge('tray', [0, 0], [0.28, -0.17], [0.62, 0.18], [1, 0]),
    hinge('bite', [0, 0.14], [0.34, -0.16], [0.65, 0.19], [1, 0.14]),
    heave('bite', [0, 4], [0.56, -8, HEAVE], [0.91, 4], [1, 4]),
    heave(
      'lid',
      [0, -1],
      [0.22, 1, EARLY_SWEEP],
      [0.43, -14, LATE_SWEEP],
      [0.81, -2],
      [1, -1],
    ),
    hinge('lid', [0, -0.12], [0.38, 0.11], [0.71, 0.26], [1, -0.12]),
    heave('squint', [0, -4], [0.51, 1], [1, -4]),
  ],
  near: [
    across('squint', [0, 0], [0.36, 7, EARLY_SWEEP], [0.63, -5], [1, -2]),
    across('bite', [0, 3], [0.37, 8, OVERSHOOT], [0.77, -9], [1, -3]),
    heave('lid', [0, 0], [0.46, 2, EARLY_SWEEP], [1, -9]),
    hinge('lid', [0, 0], [1, 0.19]),
  ],
};

/** The main course escapes. The chef goes missing. Dessert is hungry. */
export const DOME = { cloche, grinder, platter };
