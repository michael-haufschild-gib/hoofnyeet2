import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const bareEgg: PlayerPlan = {
  id: 'bareegg',
  facing: -1,
  cycle: { period: 0.36 },
  contact: ['shell', -19, 2],
  crown: ['shell', 0, -40],
  joints: [
    ['shell', 'root', 0, -4, -10, 81, 2],
    ['bum', 'shell', 2, 11, 20, 51, 4],
    ['plume', 'bum', 3, 10, -4, 38, 3, [44, 228]],
    ['toe', 'root', 1, -10, 17, 35, 1, [233, 60], -0.48],
    ['heel', 'root', 1, 12, 17, 35, 0, [233, 60], -0.48, FAR_LIMB],
  ],
  run: [
    ...tread('toe', 'heel', -0.5, -4, 10, 8, -1),
    hinge('shell', [0, 0.18], [0.51, -0.17], [1, 0.18]),
    heave('shell', [0, -2], [0.24, 3], [0.5, -3], [0.77, 4], [1, -2]),
    across('bum', [0, 2], [0.54, -8], [1, 2]),
    hinge('bum', [0, -0.31], [0.46, 0.23], [1, -0.31]),
    hinge('plume', [0, 0.36], [0.29, -0.46], [0.68, 0.62], [1, 0.36]),
  ],
  near: [
    across('bum', [0, 7], [0.56, 13, SNAP], [1, -5]),
    heave('bum', [0, 1], [0.48, -5], [1, 3]),
    hinge('plume', [0, 0], [0.41, -0.59], [1, 0.14]),
  ],
};

const looseHalo: PlayerPlan = {
  id: 'loosehalo',
  facing: -1,
  cycle: { period: 0.48 },
  contact: ['eye', -18, 2],
  crown: ['gold', 11, -43],
  joints: [
    ['gold', 'root', 0, 0, -10, 102, 4],
    ['eye', 'gold', 2, -3, 0, 53, 3],
    ['tip', 'gold', 1, -25, 12, -42, 2, [67, 217], -0.11],
    ['wing', 'gold', 1, 25, -11, 45, 2, [67, 217], 0.41],
    ['loose', 'wing', 3, 7, 1, 31, 1, [41, 233]],
  ],
  run: [
    hinge('gold', [0, 0.17], [0.58, -0.19], [1, 0.17]),
    heave('gold', [0, -3], [0.47, 5], [1, -3]),
    across('eye', [0, -1], [0.23, -5, SNAP], [0.5, 8], [0.72, 0], [1, -1]),
    heave('eye', [0, 2], [0.55, -5], [1, 2]),
    hinge('tip', [0, -0.41], [0.43, 0.68], [0.81, -0.63], [1, -0.41]),
    hinge('wing', [0, 0.29], [0.45, -0.83], [0.85, 0.51], [1, 0.29]),
    hinge('loose', [0, 0.26], [0.58, -0.36], [1, 0.26]),
  ],
  near: [
    across('eye', [0, 0], [0.45, 4, OVERSHOOT], [1, -5]),
    hinge('tip', [0, 0], [0.6, -0.31], [1, 0.14]),
    hinge('loose', [0, 0], [0.71, 0.53], [1, -0.38]),
  ],
};

const looseWig: PlayerPlan = {
  id: 'loosewig',
  facing: -1,
  cycle: { period: 0.44 },
  contact: ['duck', -20, -1],
  crown: ['duck', 1, -38],
  joints: [
    ['wig', 'root', 0, 0, 8, 91, 1],
    ['duck', 'wig', 1, -11, -6, 62, 3],
    ['curl', 'wig', 2, 17, -6, 52, 4, [140, 54]],
    ['lock', 'wig', 2, -24, -10, -53, 2, [140, 54]],
    ['bow', 'wig', 3, 19, -26, 37, 5, [146, 116]],
  ],
  run: [
    springboard(6),
    hinge('wig', [0, 0.08], [0.29, -0.24], [0.69, 0.22], [1, 0.08]),
    heave('duck', [0, -2], [0.25, 6], [0.66, -6], [1, -2]),
    hinge('curl', [0, -0.18], [0.33, 0.16], [0.61, -0.43], [1, -0.18]),
    hinge('lock', [0, 0.27], [0.42, -0.18], [0.72, 0.53], [1, 0.27]),
    hinge('bow', [0, 0.07], [0.39, 0.52], [0.74, -0.22], [1, 0.07]),
  ],
  near: [
    across('duck', [0, 1], [0.51, 7, HEAVE], [1, -8]),
    heave('bow', [0, 0], [0.47, -8], [1, 3]),
    hinge('curl', [0, 0], [0.57, -0.23], [1, 0.24]),
  ],
};

/** An egg moons the house. The halo checks behind it. The wig has been hiding a duck. */
export const FOUND = { bareEgg, looseHalo, looseWig };
