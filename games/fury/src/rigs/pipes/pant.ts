import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const fever: PlayerPlan = {
  id: 'fever',
  facing: -1,
  cycle: { stride: 83 },
  contact: ['mercury', -18, 8],
  crown: ['heart', 3, -42],
  joints: [
    ['heart', 'root', 0, 4, -3, 84, 2],
    ['mercury', 'heart', 1, -8, -1, 73, 4],
    ['tube', 'heart', 2, 0, 14, 75, 3, [135, 145], Math.PI],
    ['boot', 'root', 3, -6, 20, 37, 1, [212, 50]],
    ['heel', 'root', 3, 14, 20, 37, 0, [212, 50], 0, FAR_LIMB],
  ],
  run: [
    ...tread('boot', 'heel', -0.46, -3, 10, 4, -3),
    hinge('heart', [0, 0.15], [0.47, -0.14], [0.8, 0.18], [1, 0.15]),
    heave('heart', [0, -3], [0.26, 3], [0.54, -2], [0.8, 3], [1, -3]),
    hinge('tube', [0, -0.41], [0.34, 0.21], [0.71, -0.23], [1, -0.41]),
    hinge('mercury', [0, 0.17], [0.49, -0.16], [1, 0.17]),
  ],
  near: [
    across('tube', [0, 2], [0.53, 9], [1, -4]),
    heave('mercury', [0, 1], [0.5, 3], [1, -5]),
    hinge('mercury', [0, 0], [0.62, -0.12], [1, 0.22]),
  ],
  reaction: [
    across('mercury', [0, 0], [0.54, 8, SNAP], [0.87, -17], [1, -12]),
    hinge('tube', [0, 0], [0.53, 0.37, HEAVE], [0.81, -0.34], [1, -0.13]),
    heave('tube', [0, 0], [0.56, -7], [0.91, 2], [1, 1]),
    hinge('heart', [0, 0], [0.54, 0.18], [0.84, -0.09], [1, -0.04]),
  ],
};

const enemaSponge: PlayerPlan = {
  id: 'enemasponge',
  facing: -1,
  cycle: { stride: 87 },
  contact: ['foam', -29, 5],
  crown: ['foam', -3, -39],
  joints: [
    ['foam', 'root', 0, -3, -8, 76, 2],
    ['squint', 'foam', 3, -9, -9, 46, 3],
    ['bag', 'foam', 2, 12, 7, -61, 1, [226, 166], 0.12],
    ['foot', 'root', 1, -11, 16, 38, 0, [221, 49]],
    ['heel', 'root', 1, 9, 16, 38, 0, [221, 49], 0, FAR_LIMB],
  ],
  run: [
    ...tread('foot', 'heel', -0.57, -4, 9, 6, -1),
    hinge('foam', [0, -0.13], [0.57, 0.15], [1, -0.13]),
    heave('foam', [0, 1], [0.26, 4], [0.49, -1], [0.81, 3], [1, 1]),
    hinge('bag', [0, 0.27], [0.36, -0.37], [0.79, 0.28], [1, 0.27]),
    hinge('squint', [0, 0.18], [0.41, -0.19], [1, 0.18]),
  ],
  near: [
    across('squint', [0, 0], [0.38, 4, OVERSHOOT], [0.72, -5], [1, -2]),
    heave('bag', [0, 1], [0.6, -4], [1, 2]),
    across('bag', [0, 0], [0.47, 8], [1, -2]),
  ],
  reaction: [
    across('foam', [0, 0], [0.58, 7, SNAP], [0.84, -11], [1, -7]),
    hinge('bag', [0, 0], [0.54, -0.51], [0.88, 0.31], [1, 0.11]),
    heave('bag', [0, 0], [0.54, -8, HEAVE], [0.86, 5], [1, 2]),
    heave('squint', [0, 0], [0.62, -8], [0.88, 3], [1, 1]),
  ],
};

const goosePump: PlayerPlan = {
  id: 'goosepump',
  facing: -1,
  cycle: { stride: 92 },
  contact: ['horn', -45, 2],
  crown: ['bill', -2, -39],
  joints: [
    ['hen', 'root', 0, 9, 3, 81, 2],
    ['bill', 'hen', 1, -18, -12, 56, 3, [166, 215]],
    ['horn', 'hen', 2, -6, 10, 67, 4, [230, 144]],
    ['step', 'root', 3, -2, 14, 41, 1, [221, 43]],
    ['heel', 'root', 3, 19, 14, 41, 0, [221, 43], 0, FAR_LIMB],
  ],
  run: [
    ...tread('step', 'heel', -0.61, -5, 10, 6, -2),
    hinge('hen', [0, 0.13], [0.44, -0.18], [0.8, 0.07], [1, 0.13]),
    heave('hen', [0, -3], [0.27, 2], [0.47, -2], [0.74, 3], [1, -3]),
    hinge('bill', [0, -0.17], [0.34, 0.14], [0.76, -0.23], [1, -0.17]),
    hinge('horn', [0, 0.11], [0.28, -0.21], [0.65, 0.17], [1, 0.11]),
  ],
  near: [
    across('horn', [0, 0], [0.48, -5], [1, 2]),
    heave('bill', [0, 2], [0.53, -2], [1, 3]),
    hinge('bill', [0, 0], [0.49, 0.18], [1, -0.14]),
  ],
  reaction: [
    across('horn', [0, 0], [0.56, 15, SNAP], [0.84, -18], [1, -12]),
    hinge('horn', [0, 0], [0.54, -0.13], [0.78, 0.06], [1, 0.01]),
    heave('bill', [0, 0], [0.56, -5, HEAVE], [0.83, 3], [1, 1]),
    across('bill', [0, 0], [0.58, 10], [0.83, -9], [1, -6]),
  ],
};

/** Flying mercury, a sponge attached to a pressure bag and a goose with a second wind. */
export const PANT = { fever, enemaSponge, goosePump };
