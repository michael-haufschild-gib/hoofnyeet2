import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { FAR_LIMB, tread } from '../players/steps';

const rooster: PlayerPlan = {
  id: 'rooster',
  facing: 1,
  cycle: { stride: 83 },
  contact: ['jacket', 31, 8],
  muzzle: ['serve', 39, -30],
  joints: [
    ['jacket', 'root', 0, -7, 4, 76, 1],
    ['toque', 'jacket', 1, 12, -14, 58, 2, [110, 224]],
    ['serve', 'jacket', 3, 18, 2, 47, 3, [51, 173], 0.19],
    ['claw', 'root', 2, -12, 17, 38, 0, [105, 46]],
    ['talon', 'root', 2, 10, 17, 38, -1, [105, 46], 0, FAR_LIMB],
  ],
  run: [
    ...tread('claw', 'talon', 0.49, 3, 12, 6, -2),
    heave('jacket', [0, -3], [0.14, 2], [0.45, -3], [0.62, 2], [1, -3]),
    hinge('jacket', [0, 0.06], [0.42, -0.05], [1, 0.06]),
    hinge('toque', [0, 0.06], [0.3, -0.11], [0.73, 0.14], [1, 0.06]),
    hinge('serve', [0, -0.14], [0.62, 0.06], [1, -0.14]),
  ],
  near: [
    hinge('toque', [0, 0], [0.52, 0.15], [1, -0.07]),
    hinge('serve', [0, 0], [0.3, 0.14], [0.89, 0.58], [1, 0.48]),
  ],
  reaction: [
    hinge('jacket', [0, 0], [0.64, -0.14], [1, 0.14]),
    hinge('toque', [0, 0], [0.66, 0.22], [1, -0.25]),
    heave('jacket', [0, 0], [0.74, 6, SNAP], [1, -6]),
    across('serve', [0, 0], [0.72, -3, HEAVE], [1, 7]),
    hinge('serve', [0, 0], [0.34, 0.28], [0.7, 0.51, HEAVE], [1, -0.47]),
  ],
};

const tnt: PlayerPlan = {
  id: 'tnt',
  facing: 1,
  cycle: { period: 0.34 },
  contact: ['crate', 30, 4],
  joints: [
    ['crate', 'root', 0, 0, 12, 78, 1],
    ['fuse', 'crate', 1, -3, -29, 39, 2, [78, 220]],
    ['flame', 'fuse', 2, 25, -12, 39, 3, [137, 226]],
    ['spark', 'flame', 3, 1, -4, 24, 4],
  ],
  run: [
    heave('crate', [0, 0], [0.12, -6], [0.31, -15], [0.76, -13], [1, 0]),
    hinge('crate', [0, 0], [0.33, 0.18], [0.71, -0.21], [1, 0]),
    hinge('fuse', [0, -0.12], [0.27, -0.52], [0.61, 0.31], [1, -0.12]),
    hinge(
      'flame',
      [0, 0.38],
      [0.13, -0.28],
      [0.36, 0.44],
      [0.73, -0.48],
      [1, 0.38],
    ),
    hinge('spark', [0, 0, 'linear'], [1, Math.PI * 2]),
  ],
  near: [
    hinge('fuse', [0, 0], [0.39, 0.13], [1, -0.44]),
    hinge('flame', [0, 0], [0.47, -0.1], [1, 0.56]),
    heave('fuse', [0, -2], [0.51, 1], [1, 6]),
    across('flame', [0, 0], [0.37, 2], [1, -5]),
  ],
};

const rescue: PlayerPlan = {
  id: 'rescue',
  facing: -1,
  cycle: { stride: 111 },
  contact: ['cab', -40, 13],
  joints: [
    ['cab', 'root', 0, 1, 0, 111, 1],
    ['beacon', 'cab', 2, -15, -32, 25, 0, [144, 230]],
    ['doc', 'cab', 3, 2, -4, 63, 3, [242, 157]],
    ['front', 'root', 1, -16, 32, 33, 2],
    ['rear', 'root', 1, 33, 31, 35, 2],
  ],
  run: [
    hinge(
      'front',
      [0, 0.14],
      [0.36, -0.12],
      [0.64, 0.11],
      [0.83, -0.06],
      [1, 0.14],
    ),
    hinge('rear', [0, -0.08], [0.41, 0.12], [0.82, -0.16], [1, -0.08]),
    hinge('cab', [0, 0.03], [0.21, -0.05], [0.68, 0.04], [1, 0.03]),
    heave('cab', [0, 1], [0.2, -2], [0.39, 1], [0.74, -2], [1, 1]),
    hinge('beacon', [0, -0.18], [0.47, 0.2], [1, -0.18]),
    hinge(
      'doc',
      [0, 0.08],
      [0.24, -0.13],
      [0.58, 0.04],
      [0.71, 0.13],
      [1, 0.08],
    ),
  ],
  near: [
    across(
      'doc',
      [0, 7],
      [0.3, 11, OVERSHOOT],
      [0.59, -11],
      [0.78, 1, SNAP],
      [1, -11],
    ),
    hinge('doc', [0, 0], [0.31, -0.27], [0.6, 0.08], [1, -0.07]),
    hinge('cab', [0, 0], [0.5, -0.04], [0.88, 0.11], [1, 0.01]),
  ],
};

/** Underarm bowling, a shortening fuse and an ambulance driver demanding right of way. */
export const HOTSEAT = { rooster, tnt, rescue };
