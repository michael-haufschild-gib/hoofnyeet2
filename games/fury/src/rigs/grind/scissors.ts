import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { strut } from '../players/steps';

const tailor: PlayerPlan = {
  id: 'tailor',
  facing: -1,
  contact: ['vest', -19, 0],
  cycle: { stride: 80 },
  joints: [
    ['vest', 'root', 0, 1, 3, 67, 1],
    ['moustache', 'vest', 1, -6, -24, -65, 3, [144, 194]],
    ['snip', 'vest', 2, -9, 3, 62, 4, [237, 145]],
    ['shoe', 'root', 3, -8, 16, 35, 0, [193, 36]],
    ['boot', 'root', 3, 11, 16, 35, -1, [193, 36], 0, 0xc8bdd2ff],
  ],
  run: [
    ...strut(9, 0.4, 11),
    heave('vest', [0, 0], [0.21, -3], [0.46, 1], [0.72, -2], [1, 0]),
    hinge('moustache', [0, -0.12], [0.39, 0.1], [0.8, 0.14], [1, -0.12]),
    hinge(
      'snip',
      [0, 0.35],
      [0.27, -0.43],
      [0.49, 0.14],
      [0.72, -0.32],
      [1, 0.35],
    ),
    across('snip', [0, 2], [0.26, -6], [0.53, 7], [0.72, -3], [1, 2]),
  ],
  near: [
    hinge('moustache', [0, 0], [0.3, 0.14], [0.77, -0.07], [1, -0.08]),
    heave('snip', [0, 2], [0.56, 7], [1, -1]),
    across(
      'snip',
      [0, 0],
      [0.48, 8, HEAVE],
      [0.7, -9, SNAP],
      [0.8, -4],
      [1, -8],
    ),
  ],
};

const alarmed: PlayerPlan = {
  id: 'alarmed',
  facing: -1,
  contact: ['measure', -19, 5],
  cycle: { stride: 75 },
  joints: [
    ['measure', 'root', 0, 2, 4, 66, 1],
    ['shriek', 'measure', 1, -3, -24, -63, 3, [134, 189]],
    ['left', 'measure', 2, -21, -3, 44, 4, [105, 225], -0.56],
    ['right', 'measure', 2, 20, -4, -46, 4, [105, 225], 0.71],
    ['shoe', 'root', 3, -10, 16, 36, 0, [203, 46]],
    ['boot', 'root', 3, 9, 16, 36, -1, [203, 46], 0, 0xc8a7baff],
  ],
  run: [
    ...strut(8, 0.5, 11),
    heave('measure', [0, 2], [0.28, -4], [0.48, 1], [0.77, -3], [1, 2]),
    hinge('shriek', [0, 0.17], [0.52, -0.14], [1, 0.17]),
    hinge(
      'left',
      [0, 0.18],
      [0.24, -0.39],
      [0.5, 0.22],
      [0.7, -0.31],
      [1, 0.18],
    ),
    hinge(
      'right',
      [0, -0.32],
      [0.22, 0.41],
      [0.49, -0.15],
      [0.72, 0.48],
      [1, -0.32],
    ),
  ],
  near: [
    heave('shriek', [0, 1], [0.5, -4, OVERSHOOT], [0.78, 1], [1, -3]),
    across('shriek', [0, 3], [0.56, -5], [0.79, 1], [1, -3]),
    hinge('left', [0, 0], [0.52, 0.11, SNAP], [1, -0.5]),
    hinge('right', [0, 0], [0.58, -0.1, SNAP], [1, 0.55]),
  ],
};

const undertaker: PlayerPlan = {
  id: 'undertaker',
  facing: -1,
  contact: ['late', 26, -8],
  cycle: { stride: 139 },
  joints: [
    ['coat', 'root', 0, 2, -5, -81, 2],
    ['scream', 'coat', 1, 20, -9, 60, 3, [104, 200]],
    ['late', 'coat', 2, 18, 13, 52, 4, [92, 188], -0.46],
    ['foot', 'root', 3, -7, -2, 49, 1, [213, 31], -0.24],
    ['spur', 'root', 3, 11, -2, 50, 0, [213, 31], -0.26, 0xc69d86ff],
  ],
  run: [
    hinge(
      'foot',
      [0, 0.79, 'linear'],
      [0.37, -0.65],
      [0.59, -1.34],
      [0.92, 0.91],
      [1, 0.79],
    ),
    hinge(
      'spur',
      [0, -1.02],
      [0.13, -1.27],
      [0.45, 0.92],
      [0.52, 0.72, 'linear'],
      [0.94, -0.75],
      [1, -1.02],
    ),
    heave('coat', [0, -4], [0.17, 1], [0.4, -7], [0.69, 2], [0.9, -7], [1, -4]),
    hinge(
      'scream',
      [0, 0.14],
      [0.29, -0.21],
      [0.61, 0.1],
      [0.8, -0.15],
      [1, 0.14],
    ),
    hinge('late', [0, 0.56], [0.44, 0.01], [0.8, 0.72], [1, 0.56]),
  ],
  near: [
    across('scream', [0, 0], [0.64, 5], [1, 4]),
    hinge('late', [0, 0], [0.52, -0.26, HEAVE], [0.83, 0.31], [1, 0.16]),
    across('late', [0, 1], [0.53, 5], [1, -4]),
  ],
};

/** One badger has the scissors, the other has seen the bill. A naked bird checks his watch. */
export const SCISSORS = { tailor, alarmed, undertaker };
