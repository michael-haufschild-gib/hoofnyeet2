import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT } from '../pony-keys';

const altoCrow: PlayerPlan = {
  id: 'altocrow',
  facing: -1,
  cycle: { stride: 106 },
  contact: ['cape', -43, 10],
  crown: ['wig', -5, -54],
  joints: [
    ['cape', 'root', 0, 2, -2, 102, 3],
    ['wig', 'cape', 1, -9, -4, 75, 5, [184, 215]],
    ['wing', 'cape', 2, -1, 3, 55, 4, [49, 212], 1.05],
    ['far', 'cape', 2, -10, 10, -46, 0, [48, 215], -1.08, FAR_LIMB],
    ['foot', 'root', 3, 10, 14, 37, 2, [231, 46], -0.3],
    ['claw', 'root', 3, -3, 14, 37, 1, [231, 46], -0.3, FAR_LIMB],
  ],
  run: [
    ...tread('foot', 'claw', -0.45, -7, 12, 8, -4),
    heave('cape', [0, -4], [0.19, 3], [0.48, -4], [0.69, 2], [1, -4]),
    hinge('cape', [0, -0.08], [0.36, 0.1], [0.71, -0.11], [1, -0.08]),
    hinge('wig', [0, 0.08], [0.26, -0.12], [0.72, 0.16], [1, 0.08]),
    hinge('wing', [0, 0.24], [0.28, -0.2], [0.68, 0.29], [1, 0.24]),
    hinge('far', [0, 0.18], [0.33, -0.16], [0.76, 0.24], [1, 0.18]),
  ],
  near: [
    hinge('wig', [0, 0], [0.31, -0.27], [0.68, 0.46], [1, 0.29]),
    heave('wig', [0, 0], [0.35, 8, OVERSHOOT], [0.77, -7], [1, -4]),
    hinge('wing', [0, 0], [0.34, 0.51], [0.74, -1.27], [1, -0.68]),
    heave('wing', [0, 0], [0.31, -12], [0.71, 1], [1, -4]),
    hinge('far', [0, 0], [0.37, -0.42], [0.74, 0.25], [1, 0.1]),
  ],
};

const fanClub: PlayerPlan = {
  id: 'fanclub',
  facing: -1,
  cycle: { period: 0.62 },
  contact: ['shriek', -9, 2],
  crown: ['crest', -1, -74],
  joints: [
    ['handle', 'root', 3, -12, 10, 54, 6, [82, 142]],
    ['train', 'handle', 1, 0, 2, 81, 0, [144, 260], 1.19],
    ['tip', 'handle', 0, 1, 3, 86, 1, [158, 260], 1.05],
    ['plume', 'handle', 1, 1, 4, 88, 2, [144, 260], 0.77],
    ['rose', 'handle', 0, 1, 5, 89, 3, [158, 260], 0.63],
    ['crest', 'handle', 1, 1, 4, 87, 4, [144, 260], 0.33],
    ['pink', 'handle', 0, 1, 3, 80, 5, [158, 260], 0.22],
    ['shriek', 'handle', 2, -6, -15, 64, 7, [146, 207]],
  ],
  run: [
    heave('handle', [0, -3], [0.29, 5], [0.73, -12], [1, -3]),
    hinge('handle', [0, -0.07], [0.26, 0.11], [0.65, -0.09], [1, -0.07]),
    hinge('shriek', [0, 0.19], [0.43, -0.15], [0.79, 0.23], [1, 0.19]),
    hinge('train', [0, 0], [0.41, 0.11], [0.84, -0.03], [1, 0]),
    hinge('pink', [0, -0.04], [0.32, -0.14], [0.79, 0.05], [1, -0.04]),
  ],
  near: [
    hinge('train', [0, 0], [0.36, -0.45], [0.76, 0.46], [1, 0.38]),
    hinge('tip', [0, 0], [0.34, -0.34], [0.73, 0.32], [1, 0.26]),
    hinge('plume', [0, 0], [0.32, -0.15], [0.72, 0.19], [1, 0.14]),
    hinge('rose', [0, 0], [0.37, -0.04], [0.69, -0.02], [1, 0.05]),
    hinge('crest', [0, 0], [0.36, 0.13], [0.67, -0.17], [1, -0.1]),
    hinge('pink', [0, 0], [0.3, 0.26], [0.63, -0.36], [1, -0.29]),
    across('shriek', [0, 0], [0.3, 9], [0.76, -5], [1, -3]),
    hinge('shriek', [0, 0], [0.37, -0.21], [0.67, 0.25], [1, 0.04]),
  ],
};

const cagey: PlayerPlan = {
  id: 'cagey',
  facing: -1,
  cycle: { stride: 143 },
  contact: ['bird', -27, 5],
  crown: ['bars', -7, -41],
  joints: [
    ['tray', 'root', 2, 0, 22, 77, 1],
    ['bird', 'tray', 0, -6, -23, 72, 2],
    ['bars', 'tray', 1, 0, -38, 90, 3],
    ['talon', 'tray', 3, 19, 0, 31, 0, [224, 62], -0.26],
    ['foot', 'tray', 3, -5, 0, 31, 0, [224, 62], -0.26, FAR_LIMB],
  ],
  run: [
    springboard(15),
    hinge('talon', [0, 0], [0.15, -0.16], [0.5, -0.94], [0.9, 0.1], [1, 0]),
    hinge('foot', [0, 0], [0.13, -0.15], [0.56, 0.66], [0.85, 0.06], [1, 0]),
    hinge('bars', [0, 0.02], [0.34, -0.08], [0.76, 0.06], [1, 0.02]),
    heave('bird', [0, -2], [0.2, 1], [0.46, 0], [0.78, -8, HEAVE], [1, -2]),
    hinge('bird', [0, 0.11], [0.38, -0.14], [0.79, 0.19], [1, 0.11]),
  ],
  near: [
    across('bird', [0, 0], [0.3, 2], [0.63, -16], [0.82, -8], [1, -12]),
    hinge('bird', [0, 0], [0.41, 0.18], [0.72, -0.13], [1, -0.08]),
    hinge('bars', [0, 0], [0.43, 0.01], [0.68, 0.1], [1, 0.04]),
  ],
};

/** A high C, a fan that opens in alarm and a canary hopping its whole prison away. */
export const STALLS = { altoCrow, fanClub, cagey };
