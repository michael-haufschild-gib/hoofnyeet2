import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const siren: PlayerPlan = {
  id: 'siren',
  facing: -1,
  cycle: { period: 0.52 },
  contact: ['pout', -23, 7],
  joints: [
    ['pout', 'root', 0, -6, -4, 79, 1],
    ['curlers', 'pout', 2, 3, -17, 63, 2, [154, 209]],
    ['eyes', 'pout', 1, -9, -5, 44, 3],
    ['tail', 'pout', 3, 3, 9, 54, 0, [65, 127], 0.23],
  ],
  run: [
    heave('pout', [0, 3], [0.48, -7], [1, 3]),
    hinge('pout', [0, -0.12], [0.54, 0.14], [1, -0.12]),
    hinge(
      'tail',
      [0, 0.14],
      [0.29, -0.41],
      [0.57, 0.2],
      [0.81, -0.32],
      [1, 0.14],
    ),
    hinge('curlers', [0, 0.18], [0.26, -0.09], [0.72, -0.21], [1, 0.18]),
    heave('curlers', [0, -2], [0.25, 3], [0.63, -4], [1, -2]),
    across('eyes', [0, 0], [0.26, -2], [0.75, 2], [1, 0]),
  ],
  near: [
    hinge('eyes', [0, 0], [0.29, 0.13, SNAP], [0.52, -0.22], [1, -0.1]),
    across('eyes', [0, 0], [0.37, 6, SNAP], [0.53, -3], [1, -1]),
    hinge('pout', [0, 0], [0.23, 0.21], [0.61, -0.22], [1, 0.04]),
    hinge('tail', [0, 0], [0.44, -0.24, OVERSHOOT], [0.73, 0.18], [1, -0.17]),
    heave('curlers', [0, 0], [0.43, -4], [0.69, 4], [1, 0]),
  ],
};

const plunger: PlayerPlan = {
  id: 'plunger',
  facing: -1,
  cycle: { period: 0.42 },
  contact: ['suction', -24, 8],
  joints: [
    ['suction', 'root', 0, 0, 18, 76, 1],
    ['stick', 'suction', 1, 1, -14, 65, 0, [131, 246]],
    ['eyes', 'suction', 2, -6, -2, 57, 3],
    ['rating', 'suction', 3, 29, -2, -39, 2, [146, 160], -0.08],
  ],
  run: [
    heave(
      'suction',
      [0, 0],
      [0.12, 0, SNAP],
      [0.44, -15, HEAVE],
      [0.9, 0],
      [1, 0],
    ),
    hinge('suction', [0, 0], [0.35, 0.22], [0.7, -0.13], [0.91, 0], [1, 0]),
    hinge('stick', [0, -0.17], [0.3, 0.33], [0.74, -0.2], [1, -0.17]),
    heave('stick', [0, 2], [0.11, 12, SNAP], [0.55, -8], [1, 2]),
    heave('eyes', [0, -3], [0.14, 5], [0.69, -5], [1, -3]),
    hinge('rating', [0, 0.12], [0.21, -0.33], [0.52, 0.16], [1, 0.12]),
  ],
  near: [
    hinge('stick', [0, 0], [0.4, -0.47, SNAP], [0.62, 0.28], [1, -0.22]),
    hinge('rating', [0, 0], [0.36, -0.3, OVERSHOOT], [0.7, 2.96], [1, 2.67]),
    heave('rating', [0, 0], [0.37, -4], [0.61, -6], [1, -4]),
    across('eyes', [0, -2], [0.3, 8], [0.62, 6, SNAP], [0.82, -5], [1, -3]),
  ],
};

const stopper: PlayerPlan = {
  id: 'stopper',
  facing: -1,
  cycle: { period: 0.48 },
  contact: ['plug', -30, 6],
  joints: [
    ['plug', 'root', 0, 0, 14, 92, 2],
    ['frown', 'plug', 3, -9, 5, 60, 3],
    ['swivel', 'plug', 2, 7, -14, 31, 4, [49, 145], -1.16],
    ['chain', 'swivel', 2, 21, 0, 33, 1, [48, 144], -0.31],
    ['pull', 'chain', 1, 22, 0, 35, 0, [39, 144]],
  ],
  run: [
    heave(
      'plug',
      [0, -1],
      [0.09, 0, SNAP],
      [0.38, -14, HEAVE],
      [0.91, 0],
      [1, -1],
    ),
    hinge('plug', [0, -0.04], [0.42, 0.23], [0.74, -0.14], [1, -0.04]),
    hinge(
      'swivel',
      [0, 0.32],
      [0.23, -0.51],
      [0.54, 0.11],
      [0.79, 0.54],
      [1, 0.32],
    ),
    hinge(
      'chain',
      [0, 0.72],
      [0.18, 0.12],
      [0.46, -0.93],
      [0.71, 0.36],
      [1, 0.72],
    ),
    hinge('pull', [0, 0.51], [0.28, 1.07], [0.61, -1.09], [1, 0.51]),
    hinge('frown', [0, -0.11], [0.34, 0.12], [0.8, -0.15], [1, -0.11]),
  ],
  near: [
    across('frown', [0, 0], [0.41, 8], [0.66, -4], [1, -2]),
    heave('frown', [0, 0], [0.42, 3], [0.79, -6], [1, 0]),
    hinge('swivel', [0, 0], [0.32, 0.16, HEAVE], [0.61, -0.57], [1, 0.09]),
    hinge('chain', [0, 0], [0.51, 0.41, SNAP], [0.76, -0.49], [1, 0]),
  ],
};

/** The siren throws shade, the plunger votes thumbs-down, the plug cracks its chain. */
export const SOAK = { siren, plunger, stopper };
