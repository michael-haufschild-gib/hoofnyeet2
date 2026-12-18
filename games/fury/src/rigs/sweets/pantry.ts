import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, SNAP } from '../pony-keys';
import { springboard, strut } from '../players/steps';

const pickle: PlayerPlan = {
  id: 'pickle',
  facing: -1,
  contact: ['gherkin', -24, -13],
  cycle: { stride: 85 },
  joints: [
    ['gherkin', 'root', 0, 3, -4, 86, 1],
    ['smirk', 'gherkin', 1, -8, 8, 39, 3],
    ['hat', 'gherkin', 2, -23, -23, 46, 2, [144, 190]],
    ['shoe', 'root', 3, -7, 12, 39, 0, [222, 36], -0.16],
    ['boot', 'root', 3, 14, 12, 39, -1, [222, 36], -0.16, 0xdbcbaaff],
  ],
  run: [
    ...strut(8, 0.42, 12),
    hinge('gherkin', [0, -0.19], [0.5, 0.14], [1, -0.19]),
    heave('gherkin', [0, 1], [0.25, -3], [0.5, 1], [0.76, -2], [1, 1]),
    hinge(
      'hat',
      [0, 0.34],
      [0.31, -0.14],
      [0.64, 0.19],
      [0.85, 0.06],
      [1, 0.34],
    ),
    hinge('smirk', [0, -0.05], [0.57, 0.19], [1, -0.05]),
  ],
  near: [
    hinge('hat', [0, 0], [0.42, 0.2], [0.78, -0.22], [1, -0.17]),
    heave('hat', [0, 0], [0.51, -3], [0.74, 7], [1, 2]),
    across('smirk', [0, 4], [0.72, -5], [1, -4]),
    hinge('gherkin', [0, 0], [0.48, 0], [0.74, -0.15], [1, 0.04]),
  ],
};

const sourTrio: PlayerPlan = {
  id: 'sourtrio',
  facing: -1,
  contact: ['lead', -10, -2],
  cycle: { stride: 129 },
  joints: [
    ['lead', 'root', 0, -21, 24, 54, 2],
    ['tail', 'root', 0, 21, 23, 55, 0],
    ['queen', 'root', 0, -1, -12, 55, 4],
    ['wail', 'lead', [1, 2], -3, 2, 31, 3],
    ['wince', 'tail', [2, 1], -2, 0, 32, 1],
    ['yelp', 'queen', 1, -1, 1, 33, 5],
    ['bow', 'queen', 3, 2, -20, 37, 6],
  ],
  run: [
    ...bickering(),
    heave('queen', [0, 2], [0.22, -8], [0.52, 3], [0.75, -6], [1, 2]),
    hinge('queen', [0, 0.12], [0.4, -0.24], [0.68, -0.28], [1, 0.12]),
    hinge('bow', [0, 0.2], [0.28, -0.4], [0.57, 0.3], [0.76, -0.26], [1, 0.2]),
    across('queen', [0, -5], [0.49, 5], [1, -5]),
  ],
  near: [
    reveal('wince', [0, 2], [0.56, 1]),
    reveal('wail', [0, 1], [0.28, 2], [0.64, 1]),
    across('queen', [0, 4], [0.53, -7], [1, -6]),
    heave('bow', [0, 1], [0.53, -4], [0.84, 5], [1, 2]),
  ],
};

function bickering() {
  return [
    heave('lead', [0, 1, SNAP], [0.24, -12, HEAVE], [0.47, 0], [1, 1]),
    heave(
      'tail',
      [0, 0],
      [0.48, 0, SNAP],
      [0.72, -12, HEAVE],
      [0.94, 1],
      [1, 0],
    ),
    hinge('lead', [0, -0.19], [0.32, 0.27], [1, -0.19]),
    hinge('tail', [0, -0.08], [0.4, 0.16], [0.74, -0.32], [1, -0.08]),
  ];
}

const pudding: PlayerPlan = {
  id: 'pudding',
  facing: -1,
  contact: ['cake', -36, 9],
  cycle: { stride: 107 },
  joints: [
    ['cake', 'root', 0, 0, 10, 98, 1],
    ['glaze', 'cake', 1, 0, -20, 91, 2],
    ['sprig', 'glaze', 2, -3, -18, 42, 4, [143, 205]],
    ['gent', 'cake', 3, -4, 4, 58, 3],
  ],
  run: [
    springboard(10),
    hinge('cake', [0, 0], [0.33, -0.09], [0.6, 0.12], [0.9, 0], [1, 0]),
    heave('glaze', [0, 5], [0.25, -2], [0.51, 3], [0.76, -3, HEAVE], [1, 5]),
    hinge(
      'sprig',
      [0, 0.35],
      [0.23, -0.3],
      [0.5, 0.28],
      [0.78, -0.45],
      [1, 0.35],
    ),
    hinge('gent', [0, 0.04], [0.73, -0.12, SNAP], [1, 0.04]),
  ],
  near: [
    across('gent', [0, 2], [0.54, -6], [0.7, 1, SNAP], [1, -8]),
    heave('gent', [0, 2], [0.62, -4], [1, 4]),
    across('glaze', [0, 2], [0.58, 5], [1, -4]),
    heave('glaze', [0, 0], [0.63, 0], [1, 8]),
  ],
};

/** A tipsy dandy, a wobbling tower of pickles and the last of Christmas dinner. */
export const PANTRY = { pickle, sourTrio, pudding };
