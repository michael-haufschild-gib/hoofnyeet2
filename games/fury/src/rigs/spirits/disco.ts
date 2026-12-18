import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { springboard, strut } from '../players/steps';

const breaker: PlayerPlan = {
  id: 'breaker',
  facing: -1,
  contact: ['skull', -23, -3],
  cycle: { stride: 114 },
  joints: [
    ['skull', 'root', 0, 0, -10, 80, 3],
    ['jaw', 'skull', 1, 19, 11, 70, 2, [224, 101], 0.01],
    ['cap', 'skull', 2, 4, -21, 70, 4, [125, 175]],
    ['shoe', 'root', 3, -7, 24, 35, 1, [180, 76]],
    ['boot', 'root', 3, 12, 24, 35, 0, [180, 76], 0, 0xaca8e6ff],
  ],
  run: [
    ...strut(9, 0.38, 8),
    heave('skull', [0, 1], [0.23, -4], [0.47, 3], [0.73, -4], [1, 1]),
    hinge('skull', [0, 0.08], [0.52, -0.12], [1, 0.08]),
    hinge(
      'jaw',
      [0, 0.14],
      [0.27, -0.28, HEAVE],
      [0.43, 0.18, SNAP],
      [0.83, -0.23],
      [1, 0.14],
    ),
    hinge(
      'cap',
      [0, 0.16],
      [0.28, -0.12],
      [0.64, 0.23],
      [0.85, -0.09],
      [1, 0.16],
    ),
    heave('cap', [0, 1], [0.38, -5, HEAVE], [0.54, 1], [0.76, -4], [1, 1]),
  ],
  near: [
    hinge('cap', [0, 0], [0.5, 0.35], [0.82, -0.22], [1, 0.23]),
    hinge('skull', [0, 0], [0.59, 0.12], [1, -0.15]),
    hinge('jaw', [0, 0], [0.59, -0.09, SNAP], [1, 0.03]),
  ],
};

const horns: PlayerPlan = {
  id: 'horns',
  facing: -1,
  contact: ['fist', -9, -22],
  cycle: { period: 0.61 },
  joints: [
    ['wrist', 'root', 1, -7, 23, 47, 1],
    ['fist', 'wrist', 0, 1, -10, 74, 2, [128, 240]],
    ['gold', 'wrist', 2, 1, -10, 49, 3],
    ['fire', 'wrist', 3, 4, -1, 53, 0],
  ],
  run: [
    springboard(9),
    hinge('wrist', [0, 0.12], [0.31, -0.14], [0.72, 0.1], [1, 0.12]),
    hinge(
      'fist',
      [0, 0.13],
      [0.28, -0.18],
      [0.57, 0.22],
      [0.74, -0.11],
      [1, 0.13],
    ),
    hinge('gold', [0, -0.25], [0.54, 0.26], [1, -0.25]),
    heave('gold', [0, 2], [0.36, -6, HEAVE], [0.85, 3], [1, 2]),
    hinge(
      'fire',
      [0, 0.15],
      [0.23, -0.4],
      [0.46, 0.37],
      [0.72, -0.28],
      [1, 0.15],
    ),
  ],
  near: [
    hinge(
      'fist',
      [0, 0],
      [0.41, 0.16, HEAVE],
      [0.72, -0.45, OVERSHOOT],
      [1, -0.24],
    ),
    across('fire', [0, 0], [0.54, 5], [1, 11]),
    hinge('fire', [0, 0], [0.55, 0.25], [1, 0.41]),
  ],
};

const bling: PlayerPlan = {
  id: 'bling',
  facing: -1,
  contact: ['pendant', -11, 13],
  cycle: { stride: 138 },
  joints: [
    ['breast', 'root', 0, 0, -6, 85, 2],
    ['chain', 'breast', 1, -6, -11, 79, 3],
    ['pendant', 'chain', 2, 0, 15, 44, 4, [142, 52]],
    ['shoe', 'root', 3, -10, 22, 38, 1, [179, 68]],
    ['boot', 'root', 3, 11, 22, 38, 0, [179, 68], 0, 0x9fafe9ff],
  ],
  run: [
    ...strut(8, 0.34, 8),
    heave('breast', [0, 0], [0.28, -5], [0.48, 1], [0.79, -4], [1, 0]),
    hinge('breast', [0, -0.09], [0.51, 0.08], [1, -0.09]),
    hinge('chain', [0, 0.11], [0.36, -0.18], [0.89, 0.14], [1, 0.11]),
    heave('chain', [0, 3], [0.24, -1], [0.52, 3], [0.81, -4], [1, 3]),
    hinge('pendant', [0, 0.46], [0.49, -0.57], [1, 0.46]),
  ],
  near: [
    across('chain', [0, 1], [0.55, -3], [0.82, -6], [1, -5]),
    hinge('pendant', [0, 0], [0.41, 0.12], [0.75, -0.33], [1, 0.13]),
  ],
};

/** A chattering gold tooth, flaming devil horns and a rapper stripped down to the ribs. */
export const DISCO = { breaker, horns, bling };
