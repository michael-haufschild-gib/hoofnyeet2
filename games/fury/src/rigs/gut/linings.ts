import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const parasol: PlayerPlan = {
  id: 'parasol',
  facing: -1,
  cycle: { stride: 114 },
  contact: ['rose', -12, 9],
  joints: [
    ['rose', 'root', 0, -17, 11, 76, 2],
    ['kiss', 'rose', 3, 2, 3, 60, 4],
    ['grip', 'rose', 2, 21, 2, 58, 3, [86, 248], 0.83],
    ['shade', 'grip', 1, -0.6, -33, 74, 1, [170, 195], -0.04],
  ],
  run: [
    hinge('rose', [0, -0.11], [0.49, 0.21], [1, -0.11]),
    heave('rose', [0, 2], [0.22, 1], [0.49, -1.5], [0.74, 1], [1, 2]),
    hinge('kiss', [0, 0.06], [0.47, -0.26], [0.86, 0.09], [1, 0.06]),
    hinge('grip', [0, 0.11], [0.68, -0.23], [1, 0.11]),
    hinge('shade', [0, 0.02], [0.38, -0.04], [0.79, 0.05], [1, 0.02]),
    heave('kiss', [0, 1], [0.53, -4], [1, 1]),
  ],
  near: [
    across('kiss', [0, 0], [0.38, 8, SNAP], [0.56, -7], [1, -4]),
    hinge('kiss', [0, 0], [0.45, 0.22, OVERSHOOT], [0.67, -0.27], [1, -0.09]),
    hinge('grip', [0, 0], [0.35, -0.21], [0.72, 0.63], [1, 0.16]),
    heave('grip', [0, 0], [0.47, -6], [0.74, 2], [1, -2]),
  ],
};

const aceLiver: PlayerPlan = {
  id: 'aceliver',
  facing: -1,
  cycle: { stride: 118 },
  contact: ['belt', 31, -1],
  joints: [
    ['belt', 'root', 0, 0, -3, -99, 2],
    ['helmet', 'belt', 1, -5, -12, 73, 3],
    ['grin', 'belt', 2, 6, 1, -55, 4],
    ['shoe', 'root', 3, -14, 12, -44, 1, [155, 45]],
    ['boot', 'root', 3, 14, 12, -44, 0, [155, 45], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.51, -4, 13, 2, -0.5),
    hinge('belt', [0, 0.11], [0.45, -0.13], [1, 0.11]),
    heave('belt', [0, -4], [0.16, 2], [0.48, -3], [0.72, 3], [1, -4]),
    hinge('helmet', [0, 0.14], [0.48, -0.08], [1, 0.14]),
    heave(
      'helmet',
      [0, 0],
      [0.21, 3],
      [0.4, -4],
      [0.69, 2],
      [0.91, -2],
      [1, 0],
    ),
    hinge('grin', [0, 0.11], [0.33, -0.13], [0.74, 0.16], [1, 0.11]),
  ],
  near: [
    across('grin', [0, 0], [0.33, -9, HEAVE], [0.57, 4], [1, 3]),
    hinge('helmet', [0, 0], [0.29, -0.14], [0.68, 0.38], [1, 0.18]),
    heave('helmet', [0, -3], [0.35, -6, SNAP], [0.61, 7], [1, 2]),
    hinge('belt', [0, 0], [0.44, 0.13], [0.76, -0.14], [1, -0.08]),
  ],
};

const platelet: PlayerPlan = {
  id: 'platelet',
  facing: -1,
  cycle: { period: 0.45 },
  contact: ['bib', -28, 10],
  joints: [
    ['bib', 'root', 0, 2, 6, 98, 1],
    ['teeth', 'bib', 2, -6, 5, 52, 2],
    ['eyes', 'bib', 1, -6, -16, 56, 3],
    ['fork', 'bib', 3, 29, 15, 62, 4, [156, 212], 0.55],
  ],
  run: [
    springboard(17),
    hinge('bib', [0, 0.02], [0.31, -0.19], [0.74, 0.16], [1, 0.02]),
    hinge('teeth', [0, -0.09], [0.54, 0.15], [1, -0.09]),
    heave('teeth', [0, 2], [0.31, -2], [0.68, 5], [1, 2]),
    across('eyes', [0, -3], [0.39, 3], [0.75, -4], [1, -3]),
    hinge('fork', [0, -0.11], [0.49, 0.24], [0.85, -0.21], [1, -0.11]),
    heave('fork', [0, 0], [0.48, -6, HEAVE], [0.85, 3], [1, 0]),
  ],
  near: [
    hinge(
      'fork',
      [0, 0],
      [0.26, 0.35, HEAVE],
      [0.48, -1.78],
      [0.62, -1.71, SNAP],
      [0.76, 0.29],
      [1, -0.09],
    ),
    across('fork', [0, 0], [0.42, 1], [0.73, 3], [1, 0]),
    heave('eyes', [0, 0], [0.39, 1], [0.61, -7], [1, 2]),
    across('teeth', [0, 0], [0.44, 8], [0.68, -4], [1, -3]),
    hinge('teeth', [0, 0], [0.46, 0.21], [0.62, -0.23], [1, -0.08]),
  ],
};

/** The spleen blows a kiss, the ace guns it and the platelet licks his fork. */
export const LININGS = { parasol, aceLiver, platelet };
