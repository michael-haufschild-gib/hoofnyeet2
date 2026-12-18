import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { springboard } from '../players/steps';

const toaster: PlayerPlan = {
  id: 'toaster',
  facing: -1,
  contact: ['case', -32, 6],
  cycle: { stride: 134 },
  joints: [
    ['case', 'root', 0, 0, 13, 94, 3],
    ['sneer', 'case', 1, -10, 4, 62, 4, [144, 144], 0.07],
    ['spring', 'case', 3, -5, -4, 38, 0, [63, 222], -0.8],
    ['bread', 'spring', 2, 19, -15, 50, 1, [146, 215], 0.68],
  ],
  run: [
    springboard(8),
    hinge('case', [0, 0.02], [0.36, -0.11], [0.66, 0.07], [1, 0.02]),
    heave(
      'spring',
      [0, 2],
      [0.28, 6, SNAP],
      [0.52, -16, HEAVE],
      [0.95, 6],
      [1, 2],
    ),
    hinge(
      'spring',
      [0, -0.16],
      [0.24, 0.04],
      [0.45, 0.25],
      [0.78, -0.27],
      [1, -0.16],
    ),
    hinge('bread', [0, 0.1], [0.48, -0.32, OVERSHOOT], [0.93, 0.08], [1, 0.1]),
  ],
  near: [
    heave('sneer', [0, 3], [0.37, 0], [0.82, -2], [1, 0]),
    hinge('sneer', [0, 0], [0.5, 0.08], [1, -0.13]),
    heave('spring', [0, 1], [0.44, 3], [0.7, -4], [1, -4]),
  ],
};

const cranberry: PlayerPlan = {
  id: 'cranberry',
  facing: -1,
  contact: ['can', -32, -28],
  cycle: { stride: 100 },
  joints: [
    ['can', 'root', 0, 0, 45, 94, 1, [144, 254]],
    ['lid', 'can', 1, 0, -67, 89, 2],
    ['rage', 'can', [2, 3], 0, -35, 55, 3],
  ],
  run: [
    springboard(13),
    hinge('can', [0, -0.02], [0.38, 0.14], [0.68, -0.12], [1, -0.02]),
    hinge('lid', [0, 0], [0.23, 0.14], [0.59, -0.21], [0.85, 0.07], [1, 0]),
    heave('lid', [0, 5], [0.26, -2], [0.43, 3], [0.72, -1, HEAVE], [1, 5]),
    hinge('rage', [0, 0.07], [0.48, -0.13], [1, 0.07]),
  ],
  near: [
    reveal('rage', [0, 2], [0.59, 3]),
    heave('rage', [0, 2], [0.54, -1, SNAP], [0.74, -6], [1, 3]),
    across('rage', [0, 1], [0.49, -8], [0.75, -3], [1, -1]),
    hinge('can', [0, 0], [0.51, -0.07, SNAP], [0.91, 0.07], [1, 0.05]),
  ],
};

const omelette: PlayerPlan = {
  id: 'omelette',
  facing: -1,
  contact: ['white', -35, 1],
  cycle: { stride: 108 },
  joints: [
    ['white', 'root', 0, -1, 14, 111, 1],
    ['yolk', 'white', 1, -2, -14, 70, 2],
    ['face', 'yolk', 2, -2, -1, 56, 3, [87, 144]],
    ['left', 'yolk', 3, -20, 5, 43, 0, [246, 209]],
    ['right', 'yolk', 3, 22, 3, -43, 0, [246, 209]],
  ],
  run: [
    springboard(14),
    hinge(
      'white',
      [0, 0.06],
      [0.23, -0.14],
      [0.58, 0.16],
      [0.87, -0.05],
      [1, 0.06],
    ),
    heave('yolk', [0, 4], [0.26, -3], [0.45, 1], [0.72, -4, HEAVE], [1, 4]),
    hinge(
      'left',
      [0, 0.52],
      [0.23, -0.53],
      [0.49, 0.47],
      [0.74, -0.34],
      [1, 0.52],
    ),
    hinge(
      'right',
      [0, 0.18],
      [0.22, -0.5],
      [0.47, 0.63],
      [0.8, -0.26],
      [1, 0.18],
    ),
    hinge('face', [0, -0.13], [0.48, 0.22], [1, -0.13]),
  ],
  near: [
    across('face', [0, 5], [0.57, -7], [0.69, 1], [1, -9]),
    heave('face', [0, 0], [0.5, 4, SNAP], [0.81, -5], [1, -2]),
    hinge('left', [0, 0], [0.65, 0.07], [1, 0.6]),
    hinge('right', [0, 0], [0.67, 0], [1, -0.6]),
  ],
};

/** Spring-loaded toast, jelly losing its nerve and an egg waving for help. */
export const BREAKFAST = { toaster, cranberry, omelette };
