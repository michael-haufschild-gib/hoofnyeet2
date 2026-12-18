import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { springboard } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const germ: PlayerPlan = {
  id: 'germ',
  facing: -1,
  cycle: { period: 0.47 },
  contact: ['lick', 12, 6],
  joints: [
    ['cell', 'root', 0, 0, 4, 98, 1],
    ['drool', 'cell', 3, 17, 11, 43, 0, [201, 107], -0.77],
    ['lick', 'cell', 2, -6, 10, -56, 2, [144, 126]],
    ['left', 'cell', 1, -17, -11, 31, 4],
    ['right', 'cell', 1, 9, -12, 29, 3],
  ],
  run: [
    springboard(15),
    hinge('cell', [0, -0.02], [0.34, 0.23], [0.72, -0.16], [1, -0.02]),
    hinge(
      'drool',
      [0, 0.19],
      [0.21, -0.27],
      [0.58, -0.99],
      [0.89, -0.25],
      [1, 0.19],
    ),
    hinge('lick', [0, -0.09], [0.37, 0.14], [0.72, -0.23], [1, -0.09]),
    heave('lick', [0, 1], [0.29, -5], [0.66, 4], [1, 1]),
    hinge('left', [0, 0], [0.42, 2.28], [0.82, -0.34], [1, 0]),
    hinge('right', [0, 0.42], [0.55, -1.43], [0.78, 0.92], [1, 0.42]),
  ],
  near: [
    across('left', [0, 1], [0.37, -5, SNAP], [0.6, 4], [1, -2]),
    heave('left', [0, 0], [0.44, -7], [0.75, 3], [1, -3]),
    heave('right', [0, 0], [0.37, 4], [0.73, -10], [1, -5]),
    hinge('lick', [0, 0], [0.28, -0.18, OVERSHOOT], [0.59, 0.19], [1, 0.09]),
    hinge('drool', [0, 0], [0.5, -0.46], [1, -0.33]),
  ],
};

const friar: PlayerPlan = {
  id: 'friar',
  facing: -1,
  cycle: { stride: 103 },
  contact: ['habit', -25, 8],
  joints: [
    ['habit', 'root', 0, -7, 10, 76, 2],
    ['tail', 'root', 2, 14, 26, 60, 0, [122, 144]],
    ['chin', 'habit', 1, -1, -17, 53, 1, [182, 229]],
    ['pray', 'habit', 3, -6, 4, 46, 3, [149, 201]],
  ],
  run: [
    across('tail', [0, -7], [0.39, 10], [0.71, -2], [1, -7]),
    hinge('tail', [0, -0.08], [0.4, 0.23], [0.74, -0.31], [1, -0.08]),
    heave('tail', [0, 1], [0.4, 0], [0.73, -1], [1, 1]),
    across('habit', [0, 3], [0.33, -5], [0.72, 5], [1, 3]),
    hinge('habit', [0, -0.12], [0.45, 0.14], [1, -0.12]),
    heave('habit', [0, 1], [0.33, -4], [0.69, 3], [1, 1]),
    hinge('chin', [0, 0.09], [0.37, -0.27], [0.69, 0.14], [1, 0.09]),
    heave('pray', [0, 1], [0.28, -6], [0.61, 6], [0.82, -1], [1, 1]),
  ],
  near: [
    hinge(
      'chin',
      [0, 0],
      [0.27, 0.21, HEAVE],
      [0.5, -0.53],
      [0.76, 0.31],
      [1, -0.16],
    ),
    heave(
      'chin',
      [0, 0],
      [0.33, -5],
      [0.49, 6, OVERSHOOT],
      [0.85, -8],
      [1, -4],
    ),
    hinge('pray', [0, 0], [0.3, -0.46], [0.55, 0.2], [1, -0.32]),
    across('pray', [0, 0], [0.47, 5, SNAP], [0.68, -8], [1, -5]),
  ],
};

const pill: PlayerPlan = {
  id: 'pill',
  facing: -1,
  cycle: { stride: 222 },
  contact: ['lids', -18, 1],
  joints: [
    ['dose', 'root', 0, 0, 0, 106, 1, [144, 144], 0.32],
    ['lids', 'root', 1, -4, -7, 59, 5],
    ['tongue', 'root', 2, -5, 5, 34, 4, [144, 114]],
    ['foam', 'dose', 3, 16, -13, 40, 3],
    ['pop', 'foam', 3, -10, -9, 23, 2],
  ],
  run: [
    hinge('dose', [0, 0, 'linear'], [1, -Math.PI * 2]),
    heave(
      'root',
      [0, 23, 'linear'],
      [0.05, 14, 'linear'],
      [0.12, 5, [0.3, 0.64, 0.58, 1]],
      [0.25, -4, [0.42, 0, 0.7, 0.36]],
      [0.38, 4, 'linear'],
      [0.5, 22, 'linear'],
      [0.62, 4, [0.3, 0.64, 0.58, 1]],
      [0.75, -4, [0.42, 0, 0.7, 0.36]],
      [0.88, 5, 'linear'],
      [0.95, 14, 'linear'],
      [1, 23],
    ),
    hinge(
      'lids',
      [0, -0.1],
      [0.27, 0.17],
      [0.55, -0.15],
      [0.8, 0.22],
      [1, -0.1],
    ),
    across('lids', [0, -8], [0.24, 2], [0.48, -7], [0.77, 2], [1, -8]),
    hinge(
      'tongue',
      [0, -0.29],
      [0.27, 0.39],
      [0.5, -0.26],
      [0.76, 0.47],
      [1, -0.29],
    ),
    heave('tongue', [0, 0], [0.23, 10], [0.5, 0], [0.76, 9], [1, 0]),
    hinge('foam', [0, 0.47], [0.61, -0.59], [1, 0.47]),
    across('pop', [0, 3], [0.24, -5], [0.55, 6], [0.72, -3], [1, 3]),
  ],
  near: [
    hinge('lids', [0, 0], [0.36, 0.21], [0.6, -0.17], [1, -0.07]),
    heave('lids', [0, 0], [0.41, -7, SNAP], [0.57, 1], [1, -3]),
    across('tongue', [0, 2], [0.31, 8], [0.71, -6], [1, -2]),
    hinge('tongue', [0, 0], [0.24, 0.31], [0.72, -0.22], [1, 0.19]),
  ],
};

/** Crossed eyes spin apart, the friar genuflects and the pill stays stoned through a tumble. */
export const ACID = { germ, friar, pill };
