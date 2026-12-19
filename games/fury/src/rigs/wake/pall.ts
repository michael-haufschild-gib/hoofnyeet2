import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT } from '../pony-keys';

const mascara: PlayerPlan = {
  id: 'mascara',
  facing: -1,
  cycle: { stride: 79 },
  contact: ['pout', -33, 5],
  crown: ['pout', -5, -43],
  joints: [
    ['fleece', 'root', 0, 9, 3, 96, 2],
    ['pout', 'fleece', 1, -19, -14, 77, 4, [174, 194]],
    ['clutch', 'pout', 2, -29, 11, 46, 5, [130, 244], 1.88],
    ['lace', 'clutch', 3, 1, 5, 36, 6, [144, 27], -1.88],
    ['ankle', 'root', 2, -16, 16.5, 41, 0, [150, 64], 0, FAR_LIMB],
    ['heel', 'root', 2, 30, 16.5, 41, 1, [150, 64]],
    ['hock', 'root', 2, 35, 16.5, 41, 0, [150, 64], 0, FAR_LIMB],
  ],
  run: [
    hinge(
      'ankle',
      [0, -0.54],
      [0.13, -0.62],
      [0.5, 0.54, 'linear'],
      [1, -0.54],
    ),
    heave('ankle', [0, 1], [0.25, -5], [0.5, 4], [0.75, 0], [1, 1]),
    across('ankle', [0, 5], [0.39, -7], [0.5, -5, 'linear'], [1, 5]),
    ...tread('hock', 'heel', -0.54, -5, 8, 4, 1),
    heave('fleece', [0, -3], [0.16, 2], [0.44, -4], [0.66, 3], [1, -3]),
    hinge('fleece', [0, -0.08], [0.45, 0.09], [1, -0.08]),
    hinge('pout', [0, 0.09], [0.33, -0.13], [0.74, 0.12], [1, 0.09]),
    hinge('lace', [0, -0.28], [0.37, 0.23], [0.79, -0.51], [1, -0.28]),
  ],
  near: [
    across('pout', [0, 0], [0.33, 11], [0.7, -6], [1, 4]),
    heave('pout', [0, 0], [0.31, 6], [0.69, -6], [1, 6]),
    hinge('pout', [0, 0], [0.31, -0.22], [0.65, 0.29], [1, -0.27]),
    across('clutch', [0, 0], [0.27, 17], [0.43, 10], [0.65, 0], [1, 0]),
    heave(
      'clutch',
      [0, 0],
      [0.24, -24],
      [0.36, -14],
      [0.46, -23],
      [0.67, 0],
      [1, 0],
    ),
    hinge(
      'clutch',
      [0, 0],
      [0.29, 0.77],
      [0.46, 0.43],
      [0.67, -0.1],
      [1, 0.14],
    ),
    hinge('lace', [0, 0], [0.31, -0.48], [0.67, -0.94], [1, 0.54]),
  ],
};

const urnie: PlayerPlan = {
  id: 'urnie',
  facing: -1,
  cycle: { stride: 134 },
  contact: ['urn', -21, -4],
  crown: ['lid', 0, -21],
  joints: [
    ['urn', 'root', 0, 4, 18, 67, 3],
    ['ernie', 'urn', 1, 0, -21, 63, 2, [205, 225]],
    ['lid', 'ernie', 2, -16, -36, 39, 1, [144, 140], 0.39],
    ['will', 'urn', 3, 25, -13, 38, 4, [220, 74], -0.84],
  ],
  run: [
    springboard(9),
    hinge('urn', [0, 0.03], [0.28, -0.14], [0.62, 0.17], [1, 0.03]),
    heave('ernie', [0, -2], [0.18, 5], [0.35, 3], [0.71, -4, HEAVE], [1, -2]),
    hinge('ernie', [0, 0.11], [0.3, -0.12], [0.68, 0.16], [1, 0.11]),
    hinge(
      'lid',
      [0, -0.17],
      [0.25, 0.25],
      [0.55, -0.45],
      [0.8, 0.19],
      [1, -0.17],
    ),
    hinge('will', [0, 0.26], [0.22, -0.34], [0.65, -0.92], [1, 0.26]),
  ],
  near: [
    heave('ernie', [0, 0], [0.37, 10], [0.74, -3], [1, 2]),
    hinge('ernie', [0, 0], [0.41, -0.14], [0.67, 0.17], [1, -0.13]),
    across('ernie', [0, 0], [0.43, 4], [0.82, -4], [1, -6]),
    hinge('will', [0, 0], [0.55, -0.7], [1, -0.09]),
  ],
};

const stiff: PlayerPlan = {
  id: 'stiff',
  facing: -1,
  cycle: { stride: 113 },
  contact: ['stag', -40, -10],
  crown: ['stag', -4, -46],
  joints: [
    ['plaque', 'root', 0, 12, -2, 77, 2],
    ['stag', 'plaque', 1, -13, 1, 86, 3, [166, 166]],
    ['tongue', 'stag', 2, -14, 8, 42, 4, [231, 103]],
    ['caster', 'root', 3, -6, 26.6, 24, 0, [144, 34], 0, FAR_LIMB],
    ['wheel', 'root', 3, 19, 26.6, 24, 1, [144, 34]],
  ],
  run: [
    hinge('caster', [0, 0.16], [0.51, -0.13], [1, 0.16]),
    hinge('wheel', [0, -0.13], [0.4, 0.16], [1, -0.13]),
    heave('plaque', [0, -1], [0.13, 1], [0.44, -2], [0.56, 1], [1, -1]),
    hinge('plaque', [0, 0.02], [0.47, -0.08], [0.83, 0.07], [1, 0.02]),
    hinge('stag', [0, -0.16], [0.35, 0.16], [0.78, -0.02], [1, -0.16]),
    hinge(
      'tongue',
      [0, 0.37],
      [0.26, -0.63],
      [0.59, 0.05],
      [0.84, -0.42],
      [1, 0.37],
    ),
  ],
  near: [
    across('stag', [0, 0], [0.4, 5, OVERSHOOT], [0.61, -4], [1, -3]),
    hinge('stag', [0, 0], [0.39, 0.18], [0.7, -0.21], [1, -0.12]),
    hinge('tongue', [0, 0], [0.48, -0.39], [0.72, 0.36], [1, -0.49]),
  ],
};

/** A tearful trot, the reading of the will and a stag rattling on its casters. */
export const PALL = { mascara, urnie, stiff };
