import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const noodles: PlayerPlan = {
  id: 'noodles',
  facing: -1,
  cycle: { stride: 154 },
  contact: ['gut', -37, -3],
  joints: [
    ['gut', 'root', 0, 0, 3, 94, 2],
    ['straw', 'gut', 1, -8, -33, 53, 3, [144, 211], -0.17],
    ['glass', 'gut', 2, 9, -25, 33, 4, [118, 98]],
    ['loose', 'gut', 3, 22, -1, 59, 1, [60, 156]],
    ['sleeve', 'gut', 3, -21, 2, -49, 5, [60, 156]],
  ],
  run: [
    springboard(7),
    hinge('gut', [0, 0.02], [0.4, -0.18], [0.72, 0.24], [1, 0.02]),
    hinge('straw', [0, -0.16], [0.25, 0.22], [0.69, -0.27], [1, -0.16]),
    heave('straw', [0, 2], [0.29, 4], [0.63, -6], [1, 2]),
    hinge('glass', [0, 0.35], [0.48, -0.32], [0.71, 0.68], [1, 0.35]),
    hinge('loose', [0, 0.74], [0.51, -0.72], [0.79, 0.14], [1, 0.74]),
    hinge('sleeve', [0, -0.35], [0.41, 0.4], [0.77, -0.7], [1, -0.35]),
  ],
  near: [
    hinge('straw', [0, 0], [0.47, -0.22], [0.83, 0.39], [1, 0.22]),
    heave('glass', [0, 0], [0.55, 0, HEAVE], [0.83, 20], [1, 14]),
    across('glass', [0, 0], [0.59, 1, OVERSHOOT], [1, 23]),
    hinge('sleeve', [0, 0], [0.55, -0.31], [1, 0.58]),
  ],
};

const rose: PlayerPlan = {
  id: 'rose',
  facing: -1,
  cycle: { stride: 101 },
  contact: ['solo', -17, -2],
  joints: [
    ['paper', 'root', 0, 0, 14, 68, 1],
    ['solo', 'paper', [1, 2], -21, -25, 56, 4, [164, 174]],
    ['chorus', 'paper', [2, 3], 16, -21, 50, 3],
    ['heckler', 'paper', [3, 1], -1, -46, 54, 2],
  ],
  run: [
    springboard(17),
    hinge('paper', [0, 0], [0.35, 0.18], [0.76, -0.23], [1, 0]),
    hinge('solo', [0, -0.23], [0.44, 0.34], [1, -0.23]),
    heave('solo', [0, -1], [0.38, 3], [0.66, -8], [1, -1]),
    hinge('chorus', [0, 0.41], [0.52, -0.22], [1, 0.41]),
    across('chorus', [0, 5], [0.38, -2], [0.69, 12], [1, 5]),
    heave('heckler', [0, 8], [0.31, -7], [0.68, 5], [1, 8]),
    hinge('heckler', [0, 0.12], [0.57, -0.25], [1, 0.12]),
  ],
  near: [
    reveal('solo', [0, 1], [0.51, 2]),
    reveal('chorus', [0, 2], [0.67, 3]),
    reveal('heckler', [0, 3], [0.81, 1]),
    across('solo', [0, 1], [0.42, 6, SNAP], [0.69, -7], [1, -3]),
    heave('heckler', [0, 0], [0.69, -5], [0.82, -13], [1, -4]),
    across('heckler', [0, 0], [0.44, 9], [1, -11]),
  ],
};

const vibrato: PlayerPlan = {
  id: 'vibrato',
  facing: -1,
  contact: ['horns', -25, -2],
  cycle: { stride: 106 },
  joints: [
    ['tails', 'root', 0, 3, 2, 65, 2],
    ['horns', 'tails', 1, -6, -19, 77, 3, [136, 176]],
    ['count', 'tails', 2, -17, 6, -65, 4, [124, 245], -0.52],
    ['step', 'root', 3, -9, 14, -37, 0, [69, 53], -0.27],
    ['heel', 'root', 3, 12, 14, -37, 1, [69, 53], -0.27, FAR_LIMB],
  ],
  run: [
    ...tread('step', 'heel', -0.61, -5, 11, 9, -1),
    hinge('tails', [0, -0.19], [0.47, 0.15], [1, -0.19]),
    heave('tails', [0, -2], [0.28, 2], [0.51, -3], [0.73, 2], [1, -2]),
    hinge(
      'horns',
      [0, -0.21],
      [0.35, 0.18],
      [0.55, -0.32],
      [0.92, -0.14],
      [1, -0.21],
    ),
    hinge(
      'count',
      [0, -0.78],
      [0.26, 0.26, HEAVE],
      [0.52, -1.12],
      [0.72, -0.32],
      [1, -0.78],
    ),
    across('count', [0, 3], [0.25, -5], [0.79, 5], [1, 3]),
  ],
  near: [
    heave('horns', [0, 0], [0.41, 6, SNAP], [0.77, -5], [1, -2]),
    heave('count', [0, 0], [0.67, -3], [1, -2]),
    hinge('count', [0, 0], [0.46, 0.18, HEAVE], [0.73, -0.4], [1, -0.21]),
    across('horns', [0, 0], [0.46, 4], [1, -7]),
  ],
};

/** A lorgnette slips. Insults spread through the bouquet in a round. Vibrato cuts them off. */
export const CONCERTO = { noodles, rose, vibrato };
