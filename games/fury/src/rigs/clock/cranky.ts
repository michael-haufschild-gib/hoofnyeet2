import { across, heave, hinge } from '../joints';
import { springboard } from '../players/steps';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const alarm: PlayerPlan = {
  id: 'alarm',
  facing: -1,
  contact: ['dial', -25, 2],
  cycle: { stride: 104 },
  joints: [
    ['dial', 'root', 0, 0, -1, 76, 2],
    ['hand', 'dial', 1, 0, 18, 36, 3, [144, 260]],
    ['brass', 'dial', 3, -17, -21, -36, 1, [79, 243]],
    ['gong', 'dial', 3, 17, -21, 36, 1, [79, 243]],
    ['left', 'dial', 2, -12, 27, 26, 0, [144, 248], Math.PI],
    ['right', 'dial', 2, 12, 27, 26, 0, [144, 248], Math.PI],
  ],
  run: [
    springboard(11),
    hinge('dial', [0, 0], [0.39, -0.19], [0.68, 0.14], [1, 0]),
    hinge(
      'hand',
      [0, -0.49, HEAVE],
      [0.29, 0.82, OVERSHOOT],
      [0.66, -0.74],
      [1, -0.49],
    ),
    hinge(
      'brass',
      [0, -0.29],
      [0.24, 0.42],
      [0.45, -0.31],
      [0.81, 0.3],
      [1, -0.29],
    ),
    hinge(
      'gong',
      [0, 0.25],
      [0.36, -0.34],
      [0.6, 0.43],
      [0.84, -0.28],
      [1, 0.25],
    ),
    hinge('left', [0, 0.22], [0.52, 0.99], [1, 0.22]),
    hinge('right', [0, -0.22], [0.32, -0.81], [0.72, 0.29], [1, -0.22]),
  ],
  near: [
    hinge('hand', [0, 0], [0.42, 0.19, SNAP], [0.69, -0.31], [1, -0.23]),
    hinge('dial', [0, 0.07], [0.61, 0.15], [1, -0.21]),
    heave('brass', [0, 1], [0.56, 2], [1, -4]),
    heave('gong', [0, 0], [0.46, -4], [1, 1]),
  ],
};

const nest: PlayerPlan = {
  id: 'nest',
  facing: -1,
  contact: ['bird', -36, -16],
  cycle: { stride: 124 },
  joints: [
    ['house', 'root', 0, 4, 3, 94, 1],
    ['wings', 'house', 3, 0, 9, 89, 0],
    ['clock', 'house', 2, 0, 13, 37, 3, [134, 187]],
    ['bird', 'house', 1, -3, -10, 58, 4, [256, 205]],
  ],
  run: [
    springboard(8),
    hinge('house', [0, 0], [0.26, 0.08], [0.76, -0.12], [1, 0]),
    hinge('wings', [0, -0.16], [0.46, 0.18], [1, -0.16]),
    heave('wings', [0, 1], [0.37, -7], [0.84, 1], [1, 1]),
    hinge(
      'clock',
      [0, -0.49],
      [0.43, 0.41, OVERSHOOT],
      [0.86, -0.62],
      [1, -0.49],
    ),
    hinge(
      'bird',
      [0, -0.56],
      [0.21, -0.71, SNAP],
      [0.52, 0.23],
      [0.83, -0.36],
      [1, -0.56],
    ),
    across('bird', [0, 2], [0.21, 4, SNAP], [0.46, -2], [1, 2]),
  ],
  near: [
    hinge('clock', [0, 0], [0.52, -0.4], [1, Math.PI]),
    across('bird', [0, 1], [0.46, 3, SNAP], [0.72, -4], [1, -3]),
    hinge('bird', [0, -0.05], [0.53, 0.25], [1, -0.17]),
  ],
};

const pendulum: PlayerPlan = {
  id: 'pendulum',
  facing: -1,
  contact: ['bob', -18, 1],
  cycle: { period: 0.69 },
  joints: [
    ['rod', 'root', 0, -7, -52, 76, 0, [144, 31]],
    ['bob', 'rod', 1, 0, 55, 70, 1, [144, 158]],
    ['eyes', 'bob', 2, -2, 1, 48, 2],
    ['tassel', 'bob', 3, 0, 22, 26, 0, [144, 43]],
  ],
  run: [
    hinge('rod', [0, 0.41], [0.53, -0.25], [1, 0.41]),
    hinge('bob', [0, -0.28], [0.4, 0.42], [0.8, -0.17], [1, -0.28]),
    hinge('tassel', [0, 0.12], [0.22, -0.97], [0.66, 0.91], [1, 0.12]),
    across('eyes', [0, 2], [0.36, -3], [0.79, 4], [1, 2]),
    heave('eyes', [0, 1], [0.53, -4], [1, 1]),
  ],
  near: [
    across('rod', [0, 5], [0.59, 3, HEAVE], [1, -7]),
    hinge('rod', [0, 0], [0.57, -0.05], [1, 0.18]),
    hinge('eyes', [0, -0.12], [0.7, 0.19], [1, -0.17]),
  ],
};

/** The bells try to clout each other as the cuckoo uncoils and the pendulum nods off. */
export const CRANKY = { alarm, nest, pendulum };
