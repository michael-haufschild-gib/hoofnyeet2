import { across, heave, hinge } from '../joints';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import type { PlayerPlan } from '../players/repertory';
import { strut } from '../players/steps';

const frosty: PlayerPlan = {
  id: 'frosty',
  facing: -1,
  contact: ['root', -43.6, -4],
  cycle: { stride: 303 },
  joints: [
    ['glaze', 'root', 0, 0, -4, 110, 1],
    ['eyes', 'root', 1, -5, -26, 57, 3],
    ['grin', 'root', 2, -4, 2, 58, 2],
    ['jab', 'root', 3, -34, 6, 37, 0, [247, 212]],
    ['hook', 'root', 3, 32, 1, -39, 2, [247, 212]],
  ],
  run: [
    hinge('glaze', [0, 0, 'linear'], [1, -Math.PI * 2]),
    hinge(
      'jab',
      [0, -0.42],
      [0.24, 0.98, SNAP],
      [0.52, -0.31],
      [0.7, 0.69],
      [1, -0.42],
    ),
    hinge(
      'hook',
      [0, -0.86],
      [0.21, 0.41],
      [0.6, -0.99],
      [0.77, 0.22],
      [1, -0.86],
    ),
    heave('eyes', [0, 1], [0.28, -4], [0.54, 2], [0.73, -3], [1, 1]),
    hinge(
      'grin',
      [0, -0.2],
      [0.33, 0.25],
      [0.56, -0.21],
      [0.84, 0.13],
      [1, -0.2],
    ),
  ],
  near: [
    across('eyes', [0, 3], [0.52, -8], [0.79, 0, SNAP], [1, -10]),
    heave('grin', [0, -2], [0.56, 3], [1, 1]),
    hinge('jab', [0, 0], [0.54, 1.1, HEAVE], [0.74, -0.74], [1, 0.27]),
  ],
};

const donut: PlayerPlan = {
  id: 'donut',
  facing: -1,
  contact: ['bite', -41, -14],
  cycle: { stride: 417 },
  joints: [
    ['ring', 'root', 0, 0, 0, 99, 1],
    ['brow', 'root', 1, -5, -29, 55, 5],
    ['bite', 'root', 2, 10, 6, 65, 3, [231, 193]],
    ['chin', 'root', 3, 13, 4, 59, 2, [236, 87]],
  ],
  run: [
    hinge('ring', [0, 0, 'linear'], [1, -Math.PI * 2]),
    hinge(
      'bite',
      [0, 0],
      [0.37, 0.13, HEAVE],
      [0.47, 0],
      [0.79, 0.09, HEAVE],
      [0.92, 0],
      [1, 0],
    ),
    hinge(
      'chin',
      [0, 0],
      [0.33, -0.28, HEAVE],
      [0.47, 0],
      [0.79, -0.16, HEAVE],
      [0.92, 0],
      [1, 0],
    ),
    heave(
      'chin',
      [0, -2],
      [0.32, 4, HEAVE],
      [0.47, -2],
      [0.8, 3],
      [0.92, -2],
      [1, -2],
    ),
    heave('brow', [0, 2], [0.38, -5], [0.49, 2], [0.8, -2], [1, 2]),
  ],
  near: [
    across('brow', [0, 1], [0.7, -8], [1, -4]),
    hinge('chin', [0, 0], [0.72, -0.26, HEAVE], [0.96, 0.03], [1, 0]),
    hinge('bite', [0, 0], [0.65, 0.1], [1, 0]),
  ],
};

const toast: PlayerPlan = {
  id: 'toast',
  facing: -1,
  contact: ['crust', -25, 2],
  cycle: { stride: 77 },
  joints: [
    ['crust', 'root', 0, 0, -7, 84, 2],
    ['sulk', 'crust', 1, 0, -11, 51, 3],
    ['left', 'crust', 2, -21, 16, -36, 4, [245, 146]],
    ['right', 'crust', 2, 22, 15, 38, 5, [245, 146]],
    ['shoe', 'root', 3, -9, 16, 35, 1, [212, 26]],
    ['boot', 'root', 3, 10, 16, 35, 0, [212, 26], 0, 0xb7a5c6ff],
  ],
  run: [
    ...strut(8, 0.39, 10),
    hinge('crust', [0, -0.14], [0.46, 0.14], [1, -0.14]),
    heave('crust', [0, 1], [0.23, -4], [0.49, 1], [0.71, -3], [1, 1]),
    hinge('left', [0, 0.72], [0.52, -0.08], [1, 0.72]),
    hinge('right', [0, 0.08], [0.5, -0.44], [1, 0.08]),
  ],
  near: [
    across('sulk', [0, 1], [0.63, -6], [1, -6]),
    heave('sulk', [0, 1], [0.49, -3], [0.84, 3], [1, 0]),
    hinge('left', [0, 0], [0.47, -0.78, OVERSHOOT], [0.82, 0.33], [1, 0]),
    hinge('right', [0, 0], [0.58, 0.22], [0.85, -0.31], [1, -0.34]),
  ],
};

/** A motor-mouthed wheel, a sprung bear trap and toast with a grudge. */
export const PASTRIES = { frosty, donut, toast };
