import { FAR_LIMB, tread, springboard } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const moonique: PlayerPlan = {
  id: 'moonique',
  facing: -1,
  cycle: { stride: 69 },
  contact: ['helmet', -29, 5],
  joints: [
    ['rump', 'root', 0, 9, -3, 89, 2],
    ['helmet', 'rump', 1, -31, -9, 68, 5, [164, 166]],
    ['udder', 'rump', 2, 12, 15, 38, 3, [144, 85]],
    ['shoulder', 'root', 3, -13, 15, 40, 4, [167, 49]],
    ['brisket', 'root', 3, -10, 15, 40, 0, [167, 49], 0, FAR_LIMB],
    ['thigh', 'root', 3, 32, 19, 36, 4, [167, 49]],
    ['shank', 'root', 3, 29, 19, 36, 0, [167, 49], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoulder', 'brisket', -0.49, -3, 8, 3, -1),
    ...tread('shank', 'thigh', -0.55, -3, 9, 3, -1),
    hinge('rump', [0, 0.08], [0.45, -0.09], [1, 0.08]),
    heave('rump', [0, -2], [0.19, 2], [0.53, -1], [0.7, 3], [1, -2]),
    hinge('helmet', [0, -0.16], [0.51, 0.21], [1, -0.16]),
    hinge('udder', [0, 0.37], [0.27, 0.1], [0.59, -0.58], [1, 0.37]),
    heave('udder', [0, -2], [0.3, 4], [0.59, -2], [0.88, 2], [1, -2]),
  ],
  near: [
    across('helmet', [0, 0], [0.62, 6, SNAP], [0.82, -8], [1, -5]),
    heave('helmet', [0, 0], [0.51, -6], [0.84, 9], [1, 7]),
    hinge('helmet', [0, 0], [0.44, 0.14], [1, -0.26]),
    hinge('udder', [0, 0], [0.67, -0.16], [1, 0.51]),
  ],
};

const astroCow: PlayerPlan = {
  id: 'astrocow',
  facing: -1,
  cycle: { stride: 136 },
  contact: ['moo', -29, 2],
  joints: [
    ['rocket', 'root', 0, 2, -6, 106, 2],
    ['moo', 'rocket', 1, -29, -11, 71, 4, [154, 157]],
    ['boot', 'root', 2, -18, 12, 43, 3, [167, 47]],
    ['heel', 'root', 2, 18, 12, 43, 1, [167, 47], 0, FAR_LIMB],
    ['burn', 'rocket', 3, 30, -8, 49, 0, [34, 144]],
    ['jet', 'rocket', 3, 33, 9, 44, 0, [34, 144]],
  ],
  run: [
    ...tread('boot', 'heel', -0.83, -5, 16, 2, -2),
    hinge('rocket', [0, -0.13], [0.32, 0.11], [0.67, -0.17], [1, -0.13]),
    heave('rocket', [0, 1], [0.33, -4], [0.54, 1], [0.83, -3], [1, 1]),
    hinge('moo', [0, 0.32], [0.28, -0.17], [0.63, 0.37], [1, 0.32]),
    across('burn', [0, -12], [0.26, 0], [0.52, -9], [0.83, 1], [1, -12]),
    across('jet', [0, -3], [0.24, -12], [0.61, 1], [0.76, -8], [1, -3]),
    hinge('jet', [0, 0.18], [0.39, -0.18], [0.76, 0.2], [1, 0.18]),
  ],
  near: [
    hinge('moo', [0, 0], [0.4, -0.11, OVERSHOOT], [0.8, 0.23], [1, 0.06]),
    across('moo', [0, 0], [0.34, 4], [1, -7]),
    heave('moo', [0, 0], [0.46, -9, HEAVE], [1, 11]),
    across('burn', [0, -10], [0.72, 2], [1, 0]),
    across('jet', [0, -8], [0.82, 2], [1, 0]),
  ],
};

const milkBlob: PlayerPlan = {
  id: 'milkblob',
  facing: -1,
  cycle: { stride: 111 },
  contact: ['milk', -40, -10],
  joints: [
    ['milk', 'root', 0, -2, 3, 101, 1],
    ['eye', 'milk', 1, -8, -16, 54, 2],
    ['grin', 'milk', 2, -6, 14, 48, 3],
    ['splash', 'milk', 3, 17, 10, 68, 0, [51, 96]],
  ],
  run: [
    springboard(24),
    hinge('milk', [0, -0.21], [0.34, 0.12], [0.71, 0.22], [1, -0.21]),
    hinge('eye', [0, 0.17], [0.34, -0.33], [0.79, 0.2], [1, 0.17]),
    heave('eye', [0, 4], [0.49, -8], [0.78, -4], [1, 4]),
    heave('grin', [0, 0], [0.37, -9], [0.72, 4], [1, 0]),
    hinge(
      'splash',
      [0, -0.51],
      [0.31, 0.16],
      [0.53, -0.16],
      [0.88, -1.22],
      [1, -0.51],
    ),
  ],
  near: [
    across('eye', [0, 0], [0.42, 9, SNAP], [0.71, -8], [1, -5]),
    hinge('eye', [0, 0], [0.47, -0.44], [0.87, 0.36], [1, 0.28]),
    hinge('grin', [0, 0], [0.46, -0.24], [1, 0.25]),
  ],
};

/** Moonique headbutts, her calf hits the afterburner and the milk has gone off. */
export const MOONCOW = { moonique, astroCow, milkBlob };
