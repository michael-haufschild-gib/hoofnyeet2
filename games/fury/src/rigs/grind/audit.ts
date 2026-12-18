import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { springboard } from '../players/steps';

const eyeStack: PlayerPlan = {
  id: 'eyestack',
  facing: -1,
  contact: ['junior', -10, 0],
  cycle: { period: 1.04 },
  joints: [
    ['slacks', 'root', 3, 0, 34, 44, 0],
    ['junior', 'root', [1, 0, 2], -5, 15, 38, 3],
    ['manager', 'junior', [0, 1, 2], 4, -25, 35, 2],
    ['director', 'manager', [2, 0, 1], -1, -25, 38, 1],
  ],
  run: [
    hinge(
      'slacks',
      [0, -0.07],
      [0.25, 0.14],
      [0.51, -0.11],
      [0.75, 0.16],
      [1, -0.07],
    ),
    across('junior', [0, -2], [0.3, 3], [0.56, -2], [0.79, 2], [1, -2]),
    heave('junior', [0, 1], [0.18, -2], [0.48, 1], [0.7, -3], [1, 1]),
    hinge('junior', [0, -0.16], [0.34, 0.19], [0.69, -0.21], [1, -0.16]),
    hinge('manager', [0, -0.15], [0.49, 0.26], [0.78, -0.09], [1, -0.15]),
    hinge('director', [0, 0.12], [0.25, -0.32], [0.81, 0.28], [1, 0.12]),
    reveal('junior', [0, 1], [0.16, 2], [0.26, 0], [0.66, 1]),
    reveal('manager', [0, 0], [0.28, 2], [0.39, 1], [0.77, 0]),
    reveal('director', [0, 2], [0.17, 0], [0.44, 2], [0.56, 1], [0.92, 2]),
  ],
  near: [
    across('manager', [0, 2], [0.5, 4, HEAVE], [0.76, -8], [1, -6]),
    hinge('manager', [0, 0], [0.4, 0.18, HEAVE], [0.77, -0.44], [1, -0.24]),
    heave('director', [0, 2], [0.42, 8], [0.7, -2], [1, 0]),
  ],
};

const partyPrinter: PlayerPlan = {
  id: 'partyprinter',
  facing: -1,
  contact: ['tray', -24, 9],
  cycle: { period: 0.78 },
  joints: [
    ['tray', 'root', 0, 0, 8, 84, 2],
    ['confetti', 'tray', 1, -13, 7, 51, 3, [223, 99], 0.07],
    ['drunk', 'tray', 2, -4, -9, 56, 4],
    ['hat', 'tray', 3, 15, -24, 44, 1, [116, 215]],
  ],
  run: [
    hinge('tray', [0, -0.08], [0.43, 0.11], [0.67, -0.13], [1, -0.08]),
    heave('tray', [0, 0], [0.31, -2], [0.49, -8, HEAVE], [0.71, 0], [1, 0]),
    hinge(
      'hat',
      [0, 0.17],
      [0.18, -0.32],
      [0.51, 0.42],
      [0.84, -0.29],
      [1, 0.17],
    ),
    hinge('drunk', [0, 0.16], [0.4, -0.17], [0.63, 0.2], [1, 0.16]),
    across(
      'confetti',
      [0, 2],
      [0.42, 9, SNAP],
      [0.64, -11],
      [0.86, -4],
      [1, 2],
    ),
    hinge('confetti', [0, -0.31], [0.49, 0.09], [0.76, -0.42], [1, -0.31]),
  ],
  near: [
    across('drunk', [0, 4], [0.45, -3], [0.67, 2], [1, -5]),
    hinge('hat', [0, 0], [0.53, -0.46, OVERSHOOT], [1, 0.24]),
    hinge('confetti', [0, 0], [0.58, 0, HEAVE], [1, 0.5]),
  ],
};

const springSuit: PlayerPlan = {
  id: 'springsuit',
  facing: -1,
  contact: ['coin', -15, 3],
  cycle: { stride: 117 },
  joints: [
    ['knee', 'root', 3, 6, 30, 31, 3, [225, 99]],
    ['heel', 'root', 3, -3, 29, -32, 1, [225, 99], 0, 0xd6bbdfff],
    ['spring', 'root', 2, 0, 33, 45, 2, [155, 259]],
    ['cuff', 'spring', 0, 0, -41, 90, 4],
    ['coin', 'cuff', 1, -4, -23, 49, 5],
  ],
  run: [
    springboard(7),
    hinge('knee', [0, 0], [0.24, 0.32], [0.64, 0.53], [0.92, 0.09], [1, 0]),
    hinge('heel', [0, 0], [0.42, -0.56], [0.74, -0.38], [1, 0]),
    hinge('spring', [0, 0.09], [0.32, -0.12], [0.7, 0.11], [1, 0.09]),
    heave(
      'cuff',
      [0, 8],
      [0.15, 10, SNAP],
      [0.43, -3],
      [0.65, -1],
      [0.93, 9],
      [1, 8],
    ),
    hinge('cuff', [0, -0.09], [0.39, 0.18], [0.78, -0.17], [1, -0.09]),
    hinge('coin', [0, 0.25], [0.28, -0.19], [0.66, 0.25], [1, 0.25]),
  ],
  near: [
    hinge('spring', [0, 0], [0.52, -0.11, HEAVE], [0.73, -0.27], [1, -0.23]),
    across('coin', [0, 0], [0.49, 3], [0.78, -3], [1, -1]),
    heave('coin', [0, 0], [0.51, 4], [0.72, -2], [1, 0]),
  ],
};

/** A blink ripples up the chain of command. The printer and the accountant lose lunch. */
export const AUDIT = { eyeStack, partyPrinter, springSuit };
