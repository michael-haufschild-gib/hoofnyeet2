import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { EARLY_SWEEP, HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { strut } from '../players/steps';

const tennisDoc: PlayerPlan = {
  id: 'tennisdoc',
  facing: -1,
  contact: ['serve', 14, 2],
  cycle: { stride: 101 },
  joints: [
    ['scrubs', 'root', 0, 1, 3, 61, 2],
    ['specs', 'scrubs', 1, -5, -20, 63, 3, [154, 202]],
    ['serve', 'scrubs', 2, -16, 4, -58, 4, [61, 204]],
    ['shoe', 'root', 3, -7, 17, 35, 1, [208, 45]],
    ['boot', 'root', 3, 9, 17, 35, 0, [208, 45], 0, 0xabb9caff],
  ],
  run: [
    ...strut(9, 0.53, 13),
    heave('scrubs', [0, 0], [0.21, -5], [0.47, 1], [0.75, -4], [1, 0]),
    hinge(
      'specs',
      [0, 0.14],
      [0.3, -0.14],
      [0.58, 0.02],
      [0.77, -0.14],
      [1, 0.14],
    ),
    hinge('serve', [0, -0.61], [0.43, -0.07, HEAVE], [0.71, -0.85], [1, -0.61]),
    across('serve', [0, 1], [0.42, -5], [0.76, 4], [1, 1]),
  ],
  near: [
    hinge(
      'serve',
      [0, 0],
      [0.49, 0.43, HEAVE],
      [0.69, -0.22, OVERSHOOT],
      [1, 0.24],
    ),
    across('serve', [0, 2], [0.49, 2, SNAP], [0.68, -10], [1, -6]),
    heave('specs', [0, 0], [0.53, -3], [0.74, 2], [1, -2]),
  ],
};

const honcho: PlayerPlan = {
  id: 'honcho',
  facing: -1,
  contact: ['tie', -23, 3],
  cycle: { period: 0.51 },
  joints: [
    ['tie', 'root', 0, 2, 4, 75, 2],
    ['beak', 'tie', 1, -6, -19, 63, 1, [222, 254], -0.19],
    ['wing', 'tie', 2, 5, 1, 68, 4, [82, 226]],
    ['far', 'tie', 2, -8, -6, 63, 0, [82, 226], -0.42, 0xbbc8dbff],
    ['case', 'tie', 3, -5, 11, 41, 5, [131, 62]],
  ],
  run: [
    heave('tie', [0, -5], [0.3, 0], [0.79, -10], [1, -5]),
    hinge('beak', [0, -0.16], [0.49, 0.21], [0.85, -0.2], [1, -0.16]),
    hinge(
      'wing',
      [0, -0.34],
      [0.26, -0.5, EARLY_SWEEP],
      [0.53, 0.88],
      [0.7, 0.94],
      [1, -0.34],
    ),
    hinge(
      'far',
      [0, -0.19],
      [0.23, -0.46, EARLY_SWEEP],
      [0.49, 0.74],
      [0.74, 0.65],
      [1, -0.19],
    ),
    hinge('case', [0, 0.05], [0.31, -0.49], [0.74, 0.6], [1, 0.05]),
  ],
  near: [
    hinge('beak', [0, 0], [0.38, 0.21, HEAVE], [0.61, -0.46], [1, -0.3]),
    across('beak', [0, 2], [0.37, 1], [0.68, -2], [1, -1]),
    hinge('case', [0, 0], [0.6, 0.41], [1, 0.6]),
  ],
};

const portraitist: PlayerPlan = {
  id: 'portraitist',
  facing: -1,
  contact: ['smock', -19, 0],
  muzzle: ['brush', -36, -38],
  cycle: { period: 0.69 },
  joints: [
    ['smock', 'root', 0, 0, 18, 64, 2],
    ['beak', 'smock', 1, -6, -34, 64, 3, [160, 204]],
    ['palette', 'smock', 2, 20, 4, -53, 1, [219, 221]],
    ['brush', 'smock', 3, -15, 4, 62, 4, [222, 224]],
  ],
  run: [
    heave('smock', [0, 0], [0.21, -3], [0.5, 1], [0.78, -4], [1, 0]),
    hinge('smock', [0, -0.06], [0.45, 0.06], [1, -0.06]),
    hinge('beak', [0, 0.16], [0.42, -0.21], [0.72, 0.1], [1, 0.16]),
    hinge('palette', [0, 0.11], [0.27, 0.41], [0.68, -0.36], [1, 0.11]),
    hinge('brush', [0, 0], [0.27, -0.36], [0.67, 0.08], [1, 0]),
  ],
  near: [
    across('beak', [0, 3], [0.6, -2], [1, -5]),
    hinge('palette', [0, 0.12], [0.59, -0.21], [1, 0.16]),
  ],
  reaction: [
    hinge('brush', [0, 0], [0.55, 0.38, HEAVE], [1, -0.42]),
    across('brush', [0, 0], [0.55, 1, SNAP], [1, -7]),
    heave('brush', [0, 0], [0.55, -2], [1, -10]),
    hinge('palette', [0, 0], [0.57, -0.33], [1, 0.41]),
    hinge('beak', [0, 0], [0.65, 0.23, HEAVE], [1, -0.2]),
  ],
};

/** Tennis elbow, a furious honk and the quickest draw in the gallery. */
export const OUTPATIENT = { tennisDoc, honcho, portraitist };
