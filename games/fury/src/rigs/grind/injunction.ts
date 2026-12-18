import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { springboard, strut } from '../players/steps';

const stamp: PlayerPlan = {
  id: 'stamp',
  facing: -1,
  contact: ['block', -37, 0],
  cycle: { stride: 108 },
  joints: [
    ['block', 'root', 0, 0, 32, 97, 2],
    ['knob', 'block', 1, 0, -10, 77, 1, [144, 243]],
    ['squint', 'block', 2, -3, -13, 62, 3],
    ['choppers', 'block', 3, -5, 5, 44, 4],
  ],
  run: [
    springboard(17),
    hinge(
      'block',
      [0, 0],
      [0.24, 0.11],
      [0.7, -0.14, HEAVE],
      [0.94, 0],
      [1, 0],
    ),
    hinge(
      'knob',
      [0, 0.18],
      [0.23, -0.21],
      [0.6, 0.32],
      [0.82, -0.09],
      [1, 0.18],
    ),
    heave(
      'knob',
      [0, 8, SNAP],
      [0.25, -4],
      [0.64, 1],
      [0.85, -3, HEAVE],
      [1, 8],
    ),
    heave('squint', [0, 4], [0.28, -1], [0.83, -2, HEAVE], [1, 4]),
    hinge('choppers', [0, 0.08], [0.44, -0.08], [1, 0.08]),
  ],
  near: [
    across('squint', [0, 5], [0.62, -8], [0.88, -5], [1, -10]),
    across('choppers', [0, 3], [0.46, -6], [1, -8]),
    hinge('knob', [0, 0], [0.6, 0.23, HEAVE], [0.91, -0.37], [1, -0.22]),
  ],
};

const judgeEgg: PlayerPlan = {
  id: 'judgeegg',
  facing: -1,
  contact: ['wig', -22, -5],
  cycle: { stride: 87 },
  joints: [
    ['robe', 'root', 0, 1, 27, 66, 2],
    ['wig', 'robe', 1, -1, -27, 72, 4, [146, 195]],
    ['ruff', 'robe', 3, -7, -2, 26, 3, [146, 90]],
    ['gavel', 'robe', 2, -23, -6, -53, 5, [114, 199], -1.03],
  ],
  run: [
    hinge('robe', [0, -0.07], [0.5, 0.07], [1, -0.07]),
    heave('robe', [0, 0, SNAP], [0.23, -4], [0.5, 1], [0.7, -5, HEAVE], [1, 0]),
    hinge('wig', [0, 0.14], [0.3, -0.1], [0.69, 0.16], [0.8, 0.03], [1, 0.14]),
    hinge(
      'gavel',
      [0, 0.23, HEAVE],
      [0.33, -0.48, SNAP],
      [0.52, -0.04],
      [1, 0.23],
    ),
    hinge(
      'ruff',
      [0, 0.24],
      [0.38, -0.17],
      [0.58, 0.19],
      [0.79, -0.14],
      [1, 0.24],
    ),
  ],
  near: [
    heave('wig', [0, 2], [0.43, -2], [0.7, 2], [1, 1]),
    across('wig', [0, 2], [0.65, -4], [1, -5]),
    hinge(
      'gavel',
      [0, 0],
      [0.4, 0.16, HEAVE],
      [0.66, -0.58, OVERSHOOT],
      [1, 0.08],
    ),
  ],
};

const officer: PlayerPlan = {
  id: 'officer',
  facing: -1,
  contact: ['halt', 15, -8],
  cycle: { stride: 83 },
  joints: [
    ['coat', 'root', 0, 0, 3, 63, 2],
    ['ears', 'coat', 1, -1, -21, 72, 4, [143, 195]],
    ['halt', 'coat', 2, -19, -2, -41, 5, [57, 210]],
    ['shoe', 'root', 3, -10, 14, 37, 1, [143, 28]],
    ['boot', 'root', 3, 8, 14, 37, 0, [143, 28], 0, 0xabbbdfff],
  ],
  run: [
    ...strut(10, 0.47, 11),
    heave('coat', [0, 1], [0.27, -3], [0.5, 1], [0.76, -3], [1, 1]),
    hinge('coat', [0, -0.08], [0.47, 0.08], [1, -0.08]),
    hinge('ears', [0, -0.13], [0.61, 0.14], [1, -0.13]),
    hinge('halt', [0, -0.71], [0.45, 0.11], [1, -0.71]),
  ],
  near: [
    across('halt', [0, 5], [0.41, 3, SNAP], [0.66, -6], [1, -5]),
    hinge('halt', [0, -0.18], [0.43, 0.18, HEAVE], [0.75, -0.32], [1, -0.39]),
    across('ears', [0, 3], [0.57, -4], [1, -5]),
  ],
};

/** Rubber stamp, egg magistrate and the long ears of the law. */
export const INJUNCTION = { stamp, judgeEgg, officer };
