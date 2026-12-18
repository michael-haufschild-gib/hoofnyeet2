import { FAR_LIMB, tread } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const pearl: PlayerPlan = {
  id: 'pearl',
  facing: -1,
  cycle: { period: 0.52 },
  contact: ['shell', -37, 2],
  joints: [
    ['shell', 'root', 0, 2, 23, 99, 3],
    ['lid', 'shell', 1, 3, -13, 89, 0, [140, 252]],
    ['precious', 'shell', 2, -9, -30, -68, 1],
    ['lick', 'shell', 3, -10, -14, 56, 4, [238, 104], -0.1],
  ],
  run: [
    heave(
      'shell',
      [0, 0],
      [0.09, 0, SNAP],
      [0.41, -13, HEAVE],
      [0.9, 0],
      [1, 0],
    ),
    hinge('shell', [0, -0.03], [0.34, 0.17], [0.72, -0.16], [1, -0.03]),
    hinge('lid', [0, 0.04], [0.2, -0.21], [0.61, 0.24], [1, 0.04]),
    hinge('precious', [0, -0.7], [0.39, 0.36], [0.69, -0.41], [1, -0.7]),
    heave('precious', [0, -3], [0.23, 4], [0.64, -7], [1, -3]),
    hinge('lick', [0, -0.16], [0.37, 0.28], [0.72, -0.27], [1, -0.16]),
  ],
  near: [
    across('lick', [0, 15], [0.34, 19, SNAP], [0.52, -8], [0.75, 2], [1, -7]),
    hinge('lick', [0, 0], [0.29, -0.14, SNAP], [0.51, 0.31], [1, 0.04]),
    across('precious', [0, 0], [0.33, 16], [0.62, -4], [1, -2]),
    hinge('precious', [0, 0], [0.42, -1.22, SNAP], [0.79, 0.82], [1, 0.28]),
    hinge('lid', [0, 0], [0.44, 0.36], [0.77, -0.15], [1, -0.03]),
  ],
};

const sudsy: PlayerPlan = {
  id: 'sudsy',
  facing: -1,
  cycle: { period: 0.39 },
  contact: ['lather', -27, 10],
  joints: [
    ['lather', 'root', 0, 1, 14, 101, 1],
    ['blob', 'lather', 1, -3, -13, 74, 2, [145, 216]],
    ['tentacle', 'blob', 3, 18, -10, 50, 5, [245, 65]],
    ['brush', 'tentacle', 2, -33, 25, 45, 4, [138, 99]],
    ['slip', 'blob', 3, 14, -14, -44, 0, [243, 61], 0, FAR_LIMB],
  ],
  run: [
    heave('lather', [0, 0], [0.31, -5], [0.54, -1], [0.74, -8], [1, 0]),
    hinge('lather', [0, 0.03], [0.45, -0.07], [1, 0.03]),
    hinge('blob', [0, -0.16], [0.39, 0.15], [0.81, -0.23], [1, -0.16]),
    heave('blob', [0, -3], [0.49, 6], [1, -3]),
    hinge('tentacle', [0, -0.31], [0.42, 0.23], [0.88, -0.25], [1, -0.31]),
    hinge('brush', [0, 0.28], [0.4, -0.24], [0.89, 0.41], [1, 0.28]),
    hinge('slip', [0, -0.61], [0.28, 0.15], [0.76, -1.24], [1, -0.61]),
  ],
  near: [
    across('blob', [0, 0], [0.43, 7], [0.76, -4], [1, -2]),
    heave('blob', [0, 0], [0.48, 3, OVERSHOOT], [0.71, -4], [1, 4]),
    hinge('tentacle', [0, 0], [0.37, -0.16, SNAP], [0.61, 0.12], [1, 0.07]),
    hinge('brush', [0, 0], [0.38, 0.35], [0.74, -0.23], [1, 0.08]),
    hinge('slip', [0, 0], [0.36, 0.31], [0.7, -0.64], [1, -0.35]),
  ],
};

const soap: PlayerPlan = {
  id: 'soap',
  facing: -1,
  cycle: { stride: 91 },
  contact: ['bar', -31, 4],
  joints: [
    ['bar', 'root', 0, 1, -2, 93, 1],
    ['grin', 'bar', 1, -6, -1, 73, 2],
    ['foam', 'bar', 2, 16, -22, 42, 3, [140, 185]],
    ['clog', 'root', 3, -11, 8, 55, 0, [235, 44]],
    ['slide', 'root', 3, 25, 8, 55, -1, [235, 44], 0, FAR_LIMB],
  ],
  run: [
    ...tread('clog', 'slide', -0.37, -4, 12, 7.5, -8.5),
    heave('bar', [0, -2], [0.18, 3], [0.46, -3], [0.67, 2], [1, -2]),
    hinge('bar', [0, 0.13], [0.5, -0.16], [1, 0.13]),
    hinge('grin', [0, -0.14], [0.52, 0.13], [1, -0.14]),
    hinge('foam', [0, 0.24], [0.42, -0.29], [0.78, 0.21], [1, 0.24]),
    heave('foam', [0, 2], [0.31, -5], [0.58, 3], [0.82, -3], [1, 2]),
  ],
  near: [
    across('grin', [0, 0], [0.33, 7], [0.68, -5], [1, -2]),
    hinge('grin', [0, 0], [0.31, 0.15], [0.67, -0.07], [1, -0.14]),
    across('foam', [0, 0], [0.46, -16, OVERSHOOT], [0.73, 8], [1, -4]),
    hinge('bar', [0, 0], [0.27, -0.12], [0.5, 0.15], [1, -0.08]),
  ],
};

/** A leering pearl, a frantic scrub and the smuggest pair of clogs at the reef. */
export const SUDS = { pearl, sudsy, soap };
