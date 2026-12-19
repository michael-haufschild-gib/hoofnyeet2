import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const divorceCake: PlayerPlan = {
  id: 'divorcecake',
  facing: -1,
  cycle: { stride: 131 },
  contact: ['pearls', -27, -3],
  crown: ['top', -17, -29],
  joints: [
    ['pearls', 'root', 0, 0, 27.8, 76, 1],
    ['icing', 'pearls', 1, 22, -22, 76, 0, [228, 144]],
    ['gums', 'icing', 0, -22, -23, 59, 3],
    ['top', 'gums', 1, 17, -17, 59, 2, [228, 144]],
    ['hers', 'top', 2, -20, -13, 24, 4, [198, 239]],
    ['his', 'top', 3, -14, -13, 24, 4, [67, 239]],
  ],
  run: [
    springboard(11),
    hinge('pearls', [0, -0.03], [0.41, 0.12], [0.71, -0.08], [1, -0.03]),
    hinge('icing', [0, 0.01], [0.42, 0.25, HEAVE], [0.75, -0.04], [1, 0.01]),
    hinge(
      'top',
      [0, 0.32, HEAVE],
      [0.29, -0.04],
      [0.55, 0.21],
      [0.8, -0.03],
      [1, 0.32],
    ),
    hinge('hers', [0, -0.49], [0.31, 0.06], [0.73, -0.32], [1, -0.49]),
    hinge(
      'his',
      [0, 0.15],
      [0.23, -0.16],
      [0.55, 0.38],
      [0.83, -0.07],
      [1, 0.15],
    ),
  ],
  near: [
    hinge('icing', [0, 0], [0.36, -0.07], [0.7, 0.15], [1, -0.02]),
    hinge('hers', [0, 0], [0.32, 0.16, OVERSHOOT], [0.61, -0.64], [1, -0.25]),
    hinge('his', [0, 0], [0.32, -0.12], [0.62, 0.53], [1, 0.21]),
    across('gums', [0, 0], [0.39, 4], [0.74, -6], [1, -2]),
  ],
};

const drillBaby: PlayerPlan = {
  id: 'drillbaby',
  facing: -1,
  cycle: { period: 0.46 },
  contact: ['fist', -20, 0],
  crown: ['bit', 6, -24],
  joints: [
    ['molar', 'root', 0, 0, 1, 77, 3],
    ['bit', 'molar', 2, -2, -30, 48, 2, [146, 213]],
    ['wing', 'molar', 1, 21, -9, 50, 1, [50, 143]],
    ['bat', 'molar', 1, -15, -12, -43, 0, [50, 143], 0, FAR_LIMB],
    ['fist', 'molar', 3, -21, 1, 38, 2, [238, 142], 0, FAR_LIMB],
    ['hook', 'molar', 3, 22, 5, -35, 4, [238, 142]],
  ],
  run: [
    heave('molar', [0, 3], [0.22, 8], [0.59, -8], [1, 3]),
    hinge('molar', [0, -0.11], [0.35, 0.15], [0.76, -0.15], [1, -0.11]),
    hinge('wing', [0, -0.24], [0.23, -0.87], [0.58, 0.62], [1, -0.24]),
    hinge('bat', [0, 0.07], [0.31, 0.95], [0.68, -0.42], [1, 0.07]),
    hinge('bit', [0, 0.22], [0.41, -0.08], [0.72, 0.16], [1, 0.22]),
    hinge('fist', [0, -1.07], [0.37, -0.67], [0.74, -1.08], [1, -1.07]),
    hinge('hook', [0, 1.12], [0.29, 1.46], [0.69, 0.78], [1, 1.12]),
  ],
  near: [
    hinge('bit', [0, 0], [0.36, 0.29], [0.69, -0.45], [1, -0.28]),
    hinge('hook', [0, 0], [0.44, 0.7], [0.8, -0.35], [1, 0.45]),
    hinge('fist', [0, 0], [0.46, -0.19, SNAP], [0.71, 0.85], [1, 0.11]),
    heave('molar', [0, -8], [0.53, -12], [1, 0]),
  ],
};

const flowerSnout: PlayerPlan = {
  id: 'flowersnout',
  facing: -1,
  cycle: { stride: 101 },
  contact: ['rose', -17, 2],
  crown: ['snout', 4, -26],
  joints: [
    ['satin', 'root', 0, 14, 6, 81, 2],
    ['snout', 'satin', 1, -21, -27, 63, 4],
    ['arm', 'satin', 2, 1, -9, 39, 3, [150, 66]],
    ['rose', 'snout', 3, -15, 19, 53, 5, [158, 136]],
    ['shoe', 'root', 2, -1, 13.6, 45, 1, [150, 65]],
    ['heel', 'root', 2, 20, 13.6, 45, 0, [150, 65], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'heel', -0.61, -6, 12, 7, -1),
    heave('satin', [0, -4], [0.17, 2], [0.5, -3], [0.72, 3], [1, -4]),
    hinge('satin', [0, 0.08], [0.39, -0.09], [0.7, 0.05], [1, 0.08]),
    hinge('arm', [0, 0.83], [0.42, 0.37], [0.71, 0.92], [1, 0.83]),
    hinge('snout', [0, -0.13], [0.29, 0.08], [0.6, -0.16], [1, -0.13]),
    hinge(
      'rose',
      [0, -0.33],
      [0.25, 0.16],
      [0.48, -0.19],
      [0.8, 0.05],
      [1, -0.33],
    ),
  ],
  near: [
    hinge('snout', [0, 0], [0.43, 0.28], [0.76, -0.24], [1, 0.06]),
    across('snout', [0, 0], [0.36, 6, OVERSHOOT], [0.67, -5], [1, -3]),
    hinge('arm', [0, 0], [0.52, -0.32], [0.84, 0.56], [1, 0.36]),
    hinge('rose', [0, 0], [0.45, -0.55], [0.71, 0.12], [1, -0.46]),
  ],
};

/** Two sets of snapping dentures, a flying right hook and a tango down the aisle. */
export const LASTBITE = { divorceCake, drillBaby, flowerSnout };
