import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const captain: PlayerPlan = {
  id: 'captain',
  facing: -1,
  cycle: { stride: 128 },
  contact: ['belly', -36, 24],
  joints: [
    ['belly', 'root', 0, -3, -1, 103, 1],
    ['salute', 'belly', 2, 19, 6, 60, 2, [72, 242], 0.18],
    ['wave', 'belly', 2, -13, 18, -47, 0, [66, 240], -0.58, FAR_LIMB],
    ['grin', 'belly', 1, 4, 9, 68, 3],
    ['hat', 'grin', 3, -6, -18, 54, 4, [140, 214], -0.12],
  ],
  run: [
    hinge('belly', [0, 0.16], [0.47, -0.18], [1, 0.16]),
    heave('belly', [0, -1], [0.23, 0], [0.47, -5], [0.75, 0], [1, -1]),
    hinge('grin', [0, -0.18], [0.49, 0.15], [1, -0.18]),
    hinge('wave', [0, 0.45], [0.47, -0.45], [0.81, 0.29], [1, 0.45]),
    hinge(
      'salute',
      [0, 0.33],
      [0.24, -0.32],
      [0.46, 0.44],
      [0.72, -0.19],
      [1, 0.33],
    ),
    heave('hat', [0, -2], [0.28, 1], [0.6, -5], [0.86, 2], [1, -2]),
    hinge('hat', [0, 0.11], [0.51, -0.23], [1, 0.11]),
  ],
  near: [
    hinge('wave', [0, 0], [0.41, -0.31, SNAP], [0.7, 0.58], [1, 0.31]),
    hinge(
      'salute',
      [0, 0],
      [0.27, 0.42, OVERSHOOT],
      [0.53, -1.03],
      [0.77, -0.69],
      [1, 0.37],
    ),
    across('grin', [0, 0], [0.41, 7], [0.62, -7], [1, -4]),
    heave('grin', [0, 0], [0.32, -5], [0.64, 3], [1, -2]),
    hinge('hat', [0, 0], [0.48, 0.33], [0.71, -0.21], [1, 0.04]),
  ],
};

const queasy: PlayerPlan = {
  id: 'queasy',
  facing: -1,
  cycle: { period: 0.58 },
  contact: ['bile', -37, 21],
  joints: [
    ['bile', 'root', 0, 0, -1, 105, 1],
    ['cheeks', 'bile', 3, 0, 18, 72, 3],
    ['eyes', 'bile', 2, -3, -6, 63, 2],
    ['gloves', 'cheeks', 1, -5, 1, 55, 4, [144, 137]],
  ],
  run: [
    hinge('bile', [0, -0.14], [0.46, 0.2], [1, -0.14]),
    heave('bile', [0, -3], [0.21, 0], [0.46, -2], [0.81, 0], [1, -3]),
    hinge('cheeks', [0, 0.18], [0.51, -0.18], [1, 0.18]),
    across('cheeks', [0, 5], [0.43, -6], [0.77, 4], [1, 5]),
    heave('cheeks', [0, -1], [0.26, 3], [0.42, -2], [0.72, 4], [1, -1]),
    across('eyes', [0, -6], [0.38, 7], [0.61, 4], [0.79, -7], [1, -6]),
    heave('eyes', [0, -3], [0.39, 2], [0.77, -6], [1, -3]),
    hinge('gloves', [0, -0.18], [0.48, 0.22], [1, -0.18]),
  ],
  near: [
    heave(
      'gloves',
      [0, 1],
      [0.32, 2, HEAVE],
      [0.56, -15],
      [0.67, -14, SNAP],
      [0.79, 0],
      [1, -4],
    ),
    hinge('gloves', [0, 0], [0.34, -0.19], [0.57, 0.22], [1, -0.16]),
    heave('eyes', [0, 0], [0.43, -6, SNAP], [0.63, 3], [1, -7]),
    across('cheeks', [0, 0], [0.49, 4, OVERSHOOT], [0.73, -4], [1, -2]),
  ],
};

const screaming: PlayerPlan = {
  id: 'screaming',
  facing: -1,
  cycle: { period: 0.36 },
  contact: ['lunch', -40, 22],
  joints: [
    ['lunch', 'root', 0, 1, 0, 100, 1],
    ['eyes', 'lunch', 1, 2, -12, 64, 3],
    ['howl', 'lunch', 2, -2, 10, 61, 2, [141, 131], 0.19],
    ['left', 'lunch', 3, -13, 20, -53, 0, [43, 235], 0, FAR_LIMB],
    ['right', 'lunch', 3, 20, 8, 57, 1, [47, 235]],
  ],
  run: [
    springboard(12),
    hinge('lunch', [0, 0], [0.39, -0.24], [0.7, 0.17], [1, 0]),
    hinge('left', [0, 0.38], [0.43, -0.64], [0.85, 0.59], [1, 0.38]),
    hinge('right', [0, -0.67], [0.51, 0.72], [1, -0.67]),
    hinge('howl', [0, -0.23], [0.41, 0.19], [0.79, -0.32], [1, -0.23]),
    heave('howl', [0, 3], [0.43, -5], [1, 3]),
    heave('eyes', [0, 1], [0.54, -6], [1, 1]),
  ],
  near: [
    across('eyes', [0, 0], [0.26, 8, SNAP], [0.49, -8], [1, -4]),
    hinge('eyes', [0, 0], [0.34, 0.33], [0.62, -0.22], [1, -0.11]),
    across('howl', [0, 0], [0.35, 4], [0.64, -6], [1, -4]),
    hinge('howl', [0, 0], [0.3, 0.14], [0.67, -0.38], [1, -0.23]),
    hinge('left', [0, 0], [0.44, -0.36], [1, 0.21]),
  ],
};

/** The captain salutes, his first mate clamps down and the last passenger loses it. */
export const SEASICK = { captain, queasy, screaming };
