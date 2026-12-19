import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT } from '../pony-keys';

const poopDeck: PlayerPlan = {
  id: 'poopdeck',
  facing: -1,
  cycle: { stride: 157 },
  contact: ['bow', -30, 16],
  crown: ['captain', 0, -56],
  joints: [
    ['bow', 'root', 0, 3, 9, 84, 1],
    ['captain', 'bow', 1, -12, 0, 70, 2, [146, 244]],
    ['cutlass', 'captain', 3, 15, -8, -46, 3, [197, 235], 0.18],
    ['rudder', 'bow', 2, 28, -12, 52, 0, [169, 42], -0.42],
  ],
  run: [
    hinge('bow', [0, 0.09], [0.47, -0.1], [0.87, 0.11], [1, 0.09]),
    heave('bow', [0, 1], [0.46, -1], [0.81, 1], [1, 1]),
    heave('captain', [0, -3], [0.19, 2], [0.51, -2], [0.78, 2], [1, -3]),
    hinge('captain', [0, -0.13], [0.41, 0.14], [0.86, -0.19], [1, -0.13]),
    hinge('cutlass', [0, -0.26], [0.35, 0.61], [0.64, -0.47], [1, -0.26]),
    hinge('rudder', [0, -0.23], [0.45, 0.26], [0.8, -0.3], [1, -0.23]),
    heave('rudder', [0, 2], [0.32, -6], [0.61, 5], [1, 2]),
  ],
  near: [
    hinge('cutlass', [0, 0], [0.36, -0.42], [0.72, 0.62], [1, 0.28]),
    across('captain', [0, 0], [0.37, 4, HEAVE], [0.64, -3], [1, -2]),
    hinge('captain', [0, 0], [0.41, 0.16], [0.74, -0.18], [1, -0.1]),
    hinge('rudder', [0, 0], [0.36, -0.29], [0.67, 0.22], [1, 0.04]),
  ],
};

const pegRoll: PlayerPlan = {
  id: 'pegroll',
  facing: -1,
  cycle: { stride: 90 },
  contact: ['roll', -24, 18],
  crown: ['roll', 3, -36],
  joints: [
    ['roll', 'root', 0, -5, -8, 79, 3],
    ['boot', 'root', 2, -13, 17, 42, 2, [207, 76], -0.42],
    ['peg', 'root', 1, 12, 18, 38, 1, [144, 55]],
    ['paper', 'roll', 3, 23, 1, 58, 0, [41, 124]],
  ],
  run: [
    across(
      'boot',
      [0, -9, 'linear'],
      [0.52, 10],
      [0.59, 11],
      [0.96, -10],
      [1, -9],
    ),
    hinge(
      'boot',
      [0, 0.42, 'linear'],
      [0.52, -0.42],
      [0.58, -0.51],
      [0.97, 0.47],
      [1, 0.42],
    ),
    heave(
      'boot',
      [0, 6],
      [0.24, 0],
      [0.52, -4],
      [0.73, -12],
      [0.86, -9],
      [1, 6],
    ),
    across('peg', [0, 6], [0.14, 7], [0.42, -4], [0.5, -6, 'linear'], [1, 6]),
    hinge(
      'peg',
      [0, -0.51],
      [0.12, -0.56],
      [0.45, 0.56],
      [0.5, 0.51, 'linear'],
      [1, -0.51],
    ),
    heave('peg', [0, 3], [0.28, -6], [0.5, 2], [0.75, 0], [1, 3]),
    hinge(
      'roll',
      [0, -0.09],
      [0.28, -0.17],
      [0.58, 0.13],
      [0.91, -0.06],
      [1, -0.09],
    ),
    heave('roll', [0, 1], [0.11, 4], [0.39, -2], [0.59, 3], [0.8, -3], [1, 1]),
    hinge(
      'paper',
      [0, -0.13],
      [0.17, 0.15],
      [0.43, -0.3],
      [0.68, 0.22],
      [0.9, -0.16],
      [1, -0.13],
    ),
  ],
  near: [
    hinge('roll', [0, 0], [0.33, 0.18], [0.71, -0.12], [1, 0.04]),
    hinge('paper', [0, 0], [0.31, -0.39], [0.7, 0.15], [1, -0.27]),
    across('paper', [0, 1], [0.4, -7, OVERSHOOT], [0.74, 4], [1, 2]),
  ],
};

const narwhal: PlayerPlan = {
  id: 'narwhal',
  facing: -1,
  cycle: { period: 0.69 },
  contact: ['soap', -11, 8],
  crown: ['cap', 11, -39],
  joints: [
    ['cap', 'root', 0, 16, -6, 85, 2],
    ['tail', 'cap', 1, 18, 22, 41, 0, [66, 211], 0.4],
    ['horn', 'cap', 2, -26, 2, 47, 4, [231, 149], 0.21],
    ['soap', 'horn', 3, -32, -4, 42, 3],
  ],
  run: [
    heave('cap', [0, 2], [0.27, 4], [0.65, -8], [1, 2]),
    hinge('cap', [0, 0.11], [0.32, 0.18], [0.73, -0.19], [1, 0.11]),
    hinge(
      'tail',
      [0, -0.42, HEAVE],
      [0.39, 0.42],
      [0.63, -0.54],
      [0.88, -0.13],
      [1, -0.42],
    ),
    hinge('horn', [0, 0.02], [0.27, -0.14], [0.6, 0.07], [1, 0.02]),
    hinge('soap', [0, 0.26], [0.26, -0.38], [0.71, 0.18], [1, 0.26]),
    across('soap', [0, 3], [0.4, 7], [0.62, 0], [1, 3]),
  ],
  near: [
    hinge('cap', [0, 0], [0.4, -0.12], [0.78, 0.04], [1, -0.03]),
    hinge('tail', [0, 0], [0.36, 0.31, OVERSHOOT], [0.71, -0.5], [1, -0.21]),
    across('soap', [0, 0], [0.46, 7, OVERSHOOT], [0.75, -3], [1, -2]),
    hinge('soap', [0, 0], [0.41, -0.37], [0.67, 0.41], [1, -0.24]),
  ],
};

/** A captain at the porcelain helm, a pirate on his last sheet and a sailor cutting through suds. */
export const DAVY = { poopDeck, pegRoll, narwhal };
