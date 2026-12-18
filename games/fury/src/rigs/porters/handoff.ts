import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const yolkPorter: PlayerPlan = {
  id: 'yolkporter',
  facing: -1,
  cycle: { stride: 97 },
  contact: ['ball', -25, 8],
  muzzle: ['palm', 19, -42],
  joints: [
    ['ball', 'root', 0, 0, -10, 72, 2],
    ['face', 'ball', 1, -3, 0, 64, 4],
    ['palm', 'root', 2, -19, -35, 66, 1, [166, 116]],
    ['brace', 'palm', 2, 40, 0, -66, 3, [166, 116]],
    ['shoe', 'root', 3, -11, 12, 45, 1, [184, 55]],
    ['boot', 'root', 3, 14, 12, 45, 0, [184, 55], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.45, -4, 10, 3, -3),
    hinge('ball', [0, -0.18], [0.43, 0.17], [1, -0.18]),
    heave('ball', [0, -2], [0.18, 1], [0.46, -2], [0.75, 2], [1, -2]),
    hinge('face', [0, 0.09], [0.39, -0.14], [0.69, 0.11], [1, 0.09]),
    across('palm', [0, 0], [0.37, 4], [0.77, -3], [1, 0]),
    heave('palm', [0, 2], [0.25, 4], [0.58, -5], [0.85, 3], [1, 2]),
    hinge('brace', [0, -0.14], [0.48, 0.18], [1, -0.14]),
  ],
  near: [
    across('face', [0, 2], [0.33, 6, SNAP], [0.58, -4], [1, -1]),
    hinge('ball', [0, 0], [0.32, 0.18], [0.72, -0.19], [1, -0.13]),
    hinge('brace', [0, 0], [0.42, 0.17], [1, -0.06]),
    heave('palm', [0, 0], [0.21, -3], [0.48, 4, OVERSHOOT], [0.73, -3], [1, 0]),
  ],
};

const pigeonPost: PlayerPlan = {
  id: 'pigeonpost',
  facing: -1,
  cycle: { stride: 89 },
  contact: ['satchel', -32, 7],
  muzzle: ['wing', 38, -57],
  joints: [
    ['satchel', 'root', 0, 0, 3, 90, 2],
    ['head', 'satchel', 1, -27, -18, 68, 4, [135, 203]],
    ['wing', 'satchel', 2, 7, -1, 67, 3, [89, 215]],
    ['shoe', 'root', 3, -7, 22, 40, 1, [227, 72], -0.34],
    ['boot', 'root', 3, 20, 22, 40, 0, [227, 72], -0.34, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.4, -3, 9, -2, -6),
    hinge('satchel', [0, 0.03], [0.52, -0.04], [1, 0.03]),
    heave('satchel', [0, -2], [0.21, 2], [0.51, -3], [0.76, 1], [1, -2]),
    across(
      'head',
      [0, -5],
      [0.3, 4, HEAVE],
      [0.48, -6],
      [0.81, 3, HEAVE],
      [1, -5],
    ),
    hinge(
      'head',
      [0, -0.16],
      [0.28, 0.21],
      [0.51, -0.19],
      [0.74, 0.14],
      [1, -0.16],
    ),
    hinge('wing', [0, 0.05], [0.46, -0.07], [0.81, 0.08], [1, 0.05]),
    heave('wing', [0, 2], [0.24, -3], [0.49, 2], [0.75, -4], [1, 2]),
  ],
  near: [
    hinge('head', [0, 0], [0.32, 0.19, SNAP], [0.59, -0.21], [1, -0.05]),
    heave('head', [0, 0], [0.38, -7], [0.76, 5], [1, 1]),
    across('wing', [0, 1], [0.57, -3], [1, 4]),
    hinge('wing', [0, 0], [0.54, 0.05], [1, -0.03]),
  ],
};

const syrupBandit: PlayerPlan = {
  id: 'syrupbandit',
  facing: -1,
  cycle: { stride: 101 },
  contact: ['coat', -32, 0],
  muzzle: ['plate', 7, -28],
  joints: [
    ['coat', 'root', 0, 0, 6, 94, 2],
    ['head', 'coat', 1, -26, -15, 58, 3, [155, 218]],
    ['plate', 'root', 2, 29, -24, 76, 4, [146, 67], 0.08],
    ['shoe', 'root', 3, -24, 10.5, 45, 1, [218, 58], -0.49],
    ['boot', 'root', 3, -2, 10.5, 45, 0, [218, 58], -0.49, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.43, -3, 9, 3.5, 1),
    hinge('coat', [0, 0.11], [0.5, -0.13], [1, 0.11]),
    heave('coat', [0, -1], [0.2, 2], [0.53, -3], [0.69, 2], [1, -1]),
    hinge('head', [0, -0.09], [0.45, 0.18], [0.82, -0.15], [1, -0.09]),
    heave('plate', [0, 3], [0.24, -2], [0.53, 2], [0.77, -5], [1, 3]),
    hinge('plate', [0, -0.08], [0.41, 0.07], [0.86, -0.1], [1, -0.08]),
  ],
  near: [
    across('head', [0, 0], [0.32, -3, SNAP], [0.57, -7], [1, -2]),
    hinge('head', [0, 0], [0.34, 0.11], [0.65, -0.18], [1, -0.07]),
    across('plate', [0, 0], [0.44, 4], [0.76, -3], [1, 2]),
    heave('plate', [0, 0], [0.38, -6, HEAVE], [0.64, 6], [1, -1]),
  ],
};

/** Two raised fingers, a pigeon bobbing under a parcel and a waiter fighting a short stack. */
export const HANDOFF = { yolkPorter, pigeonPost, syrupBandit };
