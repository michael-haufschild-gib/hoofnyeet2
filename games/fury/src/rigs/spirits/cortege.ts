import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { strut } from '../players/steps';

const casket: PlayerPlan = {
  id: 'casket',
  facing: -1,
  contact: ['velvet', -13, -7],
  cycle: { stride: 88 },
  joints: [
    ['velvet', 'root', 0, -6, -11, 83, 2],
    ['shriek', 'velvet', 1, -1, -8, -42, 3],
    ['lid', 'velvet', 2, 17, 1, 76, 4, [104, 150]],
    ['shoe', 'root', 3, -10, 18, 36, 1, [217, 49]],
    ['boot', 'root', 3, 2, 18, 36, 0, [217, 49], 0, 0xb4b4dcff],
  ],
  run: [
    ...strut(7, 0.42, 11),
    hinge('velvet', [0, -0.11], [0.48, 0.1], [1, -0.11]),
    heave('velvet', [0, 1], [0.2, -3], [0.5, 1], [0.71, -4], [1, 1]),
    hinge(
      'lid',
      [0, 0.13],
      [0.31, 0.29],
      [0.72, -0.16],
      [0.84, -0.09],
      [1, 0.13],
    ),
    across(
      'lid',
      [0, 0],
      [0.32, -1, HEAVE],
      [0.57, -29],
      [0.7, -29, SNAP],
      [0.96, -1],
      [1, 0],
    ),
    heave('shriek', [0, -4], [0.26, 5], [0.8, -7], [1, -4]),
  ],
  near: [
    across('shriek', [0, 2], [0.58, -4], [1, -5]),
    hinge('shriek', [0, 0], [0.67, 0.13], [1, -0.13]),
    across('lid', [0, 0], [0.45, 0], [0.78, 4], [1, 3]),
  ],
};

const cleanBones: PlayerPlan = {
  id: 'cleanbones',
  facing: -1,
  contact: ['grin', -18, -2],
  cycle: { stride: 80 },
  joints: [
    ['ribs', 'root', 0, 2, 3, 53, 2],
    ['grin', 'ribs', 1, -7, -18, 66, 4, [153, 203]],
    ['tail', 'ribs', 2, 15, 11, 63, 1, [166, 236], 0.62],
    ['shoe', 'root', 3, -6, 11, 43, 1, [227, 42]],
    ['boot', 'root', 3, 9, 11, 43, 0, [227, 42], 0, 0xcac3edff],
  ],
  run: [
    ...strut(7, 0.45, 10),
    hinge('ribs', [0, 0.08], [0.54, -0.07], [1, 0.08]),
    heave('ribs', [0, 0], [0.24, -4], [0.49, 2], [0.73, -4], [1, 0]),
    hinge(
      'grin',
      [0, -0.17],
      [0.31, 0.06],
      [0.6, -0.12],
      [0.85, 0.09],
      [1, -0.17],
    ),
    hinge('tail', [0, 0.4], [0.35, -0.31], [0.62, -0.18], [1, 0.4]),
  ],
  near: [
    across('grin', [0, 4], [0.5, -5], [0.71, -1], [1, -6]),
    hinge('tail', [0, 0], [0.63, 0.38, OVERSHOOT], [1, -0.41]),
  ],
};

const bones: PlayerPlan = {
  id: 'bones',
  facing: -1,
  contact: ['buck', -11, -4],
  cycle: { stride: 77 },
  joints: [
    ['tutu', 'root', 0, 3, 8, 64, 2],
    ['buck', 'tutu', 1, -5, -25, 67, 3, [149, 183]],
    ['pull', 'tutu', 2, -6, -6, 55, 4, [251, 159]],
    ['shoe', 'root', 3, -5, 16, 36, 1, [215, 41]],
    ['boot', 'root', 3, 11, 16, 36, 0, [215, 41], 0, 0xb4b4dcff],
  ],
  run: [
    ...strut(8, 0.44, 12),
    hinge('tutu', [0, -0.12], [0.47, 0.12], [1, -0.12]),
    heave('tutu', [0, 0], [0.23, -4], [0.48, 1], [0.76, -3], [1, 0]),
    hinge('buck', [0, -0.13], [0.34, 0.16], [0.77, -0.23], [1, -0.13]),
    hinge('pull', [0, -0.53], [0.4, -0.03, SNAP], [0.66, -0.74], [1, -0.53]),
    across('pull', [0, 2], [0.45, -4], [1, 2]),
  ],
  near: [
    across('pull', [0, 0], [0.42, 4, SNAP], [0.66, -9], [1, -2]),
    hinge('pull', [0, 0], [0.39, -0.19], [0.66, 0.38, HEAVE], [1, 0.09]),
    hinge('buck', [0, 0], [0.49, 0.21], [0.74, -0.15], [1, 0.08]),
  ],
};

/** The lid slams on a scream. A badger struts past the tooth fairy and her latest extraction. */
export const CORTEGE = { casket, cleanBones, bones };
