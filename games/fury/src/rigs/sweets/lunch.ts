import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const butter: PlayerPlan = {
  id: 'butter',
  facing: -1,
  contact: ['pat', -29, 9],
  cycle: { stride: 122 },
  joints: [
    ['dish', 'root', 1, 1, 21, 101, 0, [144, 144], 0.23],
    ['pat', 'root', 0, -2, -6, 94, 2],
    ['splash', 'pat', 3, 21, 13, 41, 1, [52, 201]],
    ['panic', 'pat', 2, -5, -3, 47, 3],
  ],
  run: [
    hinge('dish', [0, -0.28], [0.47, 0.13], [1, -0.28]),
    heave('dish', [0, -2], [0.53, 3], [1, -2]),
    across('pat', [0, -7], [0.46, 7], [0.85, -3], [1, -7]),
    heave('pat', [0, 2, HEAVE], [0.34, 6, SNAP], [0.64, -3], [1, 2]),
    hinge('pat', [0, -0.14], [0.6, 0.14], [1, -0.14]),
    hinge(
      'splash',
      [0, 0.37],
      [0.31, -0.36],
      [0.52, 0.52],
      [0.81, -0.26],
      [1, 0.37],
    ),
  ],
  near: [
    across('panic', [0, 2], [0.58, -5], [1, 2]),
    heave('panic', [0, 0], [0.55, -6], [1, 3]),
    hinge('panic', [0, 0], [0.65, -0.16], [0.84, 0.23], [1, -0.1]),
    heave('pat', [0, 0], [0.5, -1], [1, 5]),
  ],
};

const frankfurter: PlayerPlan = {
  id: 'frankfurter',
  facing: -1,
  contact: ['nag', -27, 7],
  cycle: { stride: 154 },
  joints: [
    ['bun', 'root', 0, 1, -6, 99, 3],
    ['nag', 'bun', 1, -29, -12, 72, 5, [194, 175]],
    ['tail', 'bun', 3, 35, -4, 48, 1, [54, 120]],
    ['fore', 'bun', 2, -16, 10, 44, 4, [252, 66], -0.64],
    ['aft', 'bun', 2, 25, 10, 44, 4, [252, 66], -0.68],
    ['outside', 'bun', 2, -22, 8, 43, 0, [252, 66], -0.66, 0xb68d8aff],
    ['inside', 'bun', 2, 20, 8, 43, 0, [252, 66], -0.7, 0xb68d8aff],
  ],
  run: [
    hinge(
      'fore',
      [0, 0.73, 'linear'],
      [0.35, -0.73],
      [0.58, -1.3],
      [0.91, 0.84],
      [1, 0.73],
    ),
    hinge(
      'outside',
      [0, -0.72],
      [0.16, -1.09],
      [0.46, 0.76, 'linear'],
      [0.84, -0.63],
      [1, -0.72],
    ),
    hinge('aft', [0, -0.72], [0.39, 0.87, 'linear'], [0.78, -0.81], [1, -0.72]),
    hinge(
      'inside',
      [0, 0.47, 'linear'],
      [0.27, -0.8],
      [0.53, -1.24],
      [0.84, 0.73],
      [1, 0.47],
    ),
    heave(
      'bun',
      [0, -7],
      [0.17, 0],
      [0.42, -8],
      [0.64, 0],
      [0.91, -9],
      [1, -7],
    ),
    hinge('nag', [0, 0], [0.21, -0.21], [0.47, 0.12], [0.7, -0.18], [1, 0]),
    hinge(
      'tail',
      [0, 0.28],
      [0.28, -0.54],
      [0.51, 0.22],
      [0.76, -0.44],
      [1, 0.28],
    ),
  ],
  near: [
    hinge('nag', [0, 0], [0.42, 0.12], [0.88, -0.17], [1, -0.14]),
    heave('nag', [0, 1], [0.46, -5], [0.94, 6], [1, 4]),
    hinge('tail', [0, 0], [0.68, -0.62], [1, -0.56]),
  ],
};

const ketchupQueen: PlayerPlan = {
  id: 'ketchupqueen',
  facing: -1,
  contact: ['rocket', -37, 3],
  muzzle: ['rocket', -53, 4],
  cycle: { period: 0.57 },
  joints: [
    ['rocket', 'root', 0, 0, 13, 119, 1],
    ['apron', 'rocket', 1, 9, -16, 55, 2, [144, 212]],
    ['queen', 'apron', 2, -7, -22, 59, 4, [154, 203]],
    ['wave', 'apron', 3, 11, -16, 44, 3, [38, 183]],
    ['grip', 'apron', 3, -13, -14, -30, 5, [38, 183], -0.79],
  ],
  run: [
    heave('root', [0, -8], [0.47, -1], [1, -8]),
    hinge('rocket', [0, 0.12], [0.55, -0.1], [1, 0.12]),
    hinge('apron', [0, -0.12], [0.39, 0.22], [0.66, 0.04], [1, -0.12]),
    hinge(
      'queen',
      [0, 0.14],
      [0.31, -0.19],
      [0.56, 0.09],
      [0.79, -0.1],
      [1, 0.14],
    ),
    hinge('wave', [0, -0.38], [0.52, 0.47], [1, -0.38]),
  ],
  near: [
    hinge('wave', [0, 0], [0.62, -0.32], [1, -0.47]),
    hinge('queen', [0, 0], [0.24, -0.14], [0.61, 0.18], [1, -0.01]),
    across('apron', [0, 1], [0.55, 3, OVERSHOOT], [1, -8]),
  ],
  reaction: [
    hinge('rocket', [0, 0], [0.6, -0.21, HEAVE], [1, 0.38]),
    heave('rocket', [0, 0], [0.61, 4, SNAP], [1, -5]),
    hinge('wave', [0, 0], [0.55, 0.28], [1, -0.81]),
    hinge('apron', [0, 0], [0.6, -0.17], [1, 0.24]),
  ],
};

/** Butter surfs a saucer. Mustard gallops. Her Majesty rides the squeeze bottle. */
export const LUNCH = { butter, frankfurter, ketchupQueen };
