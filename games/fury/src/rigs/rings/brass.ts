import { FAR_LIMB } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const tuba: PlayerPlan = {
  id: 'tuba',
  facing: -1,
  cycle: { period: 0.5 },
  contact: ['coil', -32, 4],
  joints: [
    ['coil', 'root', 0, 4, 16.5, 79, 1],
    ['bell', 'coil', 1, -6, -24, -64, 0, [69, 210]],
    ['lips', 'coil', 2, -21, 11, -33, 3],
    ['eyes', 'coil', 3, -6, -16, 53, 2],
  ],
  run: [
    heave(
      'coil',
      [0, 0],
      [0.11, -2, SNAP],
      [0.41, -12, HEAVE],
      [0.9, 0],
      [1, 0],
    ),
    hinge('coil', [0, -0.06], [0.41, 0.16], [0.89, -0.09], [1, -0.06]),
    hinge('bell', [0, -0.26], [0.21, 0.21], [0.65, -0.19], [1, -0.26]),
    hinge('eyes', [0, 0.17], [0.52, -0.29], [1, 0.17]),
    heave('eyes', [0, 1], [0.27, -4], [0.59, 4], [1, 1]),
    across('lips', [0, 0], [0.19, -5], [0.46, 0], [0.63, -4], [1, 0]),
    hinge('lips', [0, 0.19], [0.21, -0.23], [0.57, 0.12], [1, 0.19]),
  ],
  near: [
    hinge('bell', [0, 0], [0.32, 0.68, SNAP], [0.59, -0.69], [1, -0.33]),
    across('lips', [0, 0], [0.37, 7, OVERSHOOT], [0.62, -15], [1, -8]),
    across('eyes', [0, 0], [0.44, 7], [1, -7]),
    heave('lips', [0, 0], [0.26, 2], [0.54, -2], [1, 4]),
  ],
};

const flaps: PlayerPlan = {
  id: 'flaps',
  facing: -1,
  cycle: { period: 0.48 },
  contact: ['tail', -31, 5],
  joints: [
    ['tail', 'root', 0, 5, -8, 89, 1],
    ['seal', 'tail', 1, -24, -8, -56, 3, [132, 221]],
    ['fin', 'tail', 2, -16, -4, 49, 4, [63, 56]],
    ['horn', 'fin', 3, 21, 23, 46, 5, [229, 140], -0.18],
  ],
  run: [
    heave('tail', [0, -5], [0.39, -13], [0.78, -2], [1, -5]),
    hinge('tail', [0, -0.08], [0.33, 0.2], [0.79, -0.18], [1, -0.08]),
    hinge('seal', [0, 0.13], [0.51, -0.26], [0.8, 0.22], [1, 0.13]),
    hinge(
      'fin',
      [0, -0.26],
      [0.27, 0.48],
      [0.56, -0.64],
      [0.8, 0.18],
      [1, -0.26],
    ),
    hinge(
      'horn',
      [0, 0.14],
      [0.27, -0.51],
      [0.59, 0.43],
      [0.84, -0.22],
      [1, 0.14],
    ),
  ],
  near: [
    hinge('seal', [0, 0], [0.4, 0.37], [0.7, -0.31], [1, -0.14]),
    hinge('fin', [0, 0], [0.24, -0.28, SNAP], [0.57, 0.66], [1, 0.27]),
    hinge('horn', [0, 0], [0.33, 0.41], [0.62, -0.31], [1, -0.53]),
    across('horn', [0, 0], [0.21, -3], [0.42, 4], [0.7, -4], [1, 3]),
    heave('tail', [0, 0], [0.44, -4], [1, 0]),
  ],
};

const bumble: PlayerPlan = {
  id: 'bumble',
  facing: -1,
  cycle: { period: 0.24 },
  contact: ['sting', -32, 5],
  joints: [
    ['sting', 'root', 0, 9, 2, 80, 2],
    ['steam', 'sting', 1, -22, -11, 65, 3, [173, 205]],
    ['wing', 'sting', 2, 3, -13, -61, 1, [261, 258]],
    ['blur', 'sting', 2, -8, -11, -55, 0, [261, 258], -0.55, FAR_LIMB],
    ['jab', 'sting', 3, -1, 7, 47, 4, [263, 162]],
    ['hook', 'sting', 3, -24, -3, 40, 0, [263, 162], 0, FAR_LIMB],
  ],
  run: [
    hinge('wing', [0, -0.66], [0.47, 0.91], [1, -0.66]),
    hinge('blur', [0, 0.67], [0.56, -0.26], [1, 0.67]),
    heave('sting', [0, 0], [0.61, -7], [1, 0]),
    hinge('sting', [0, 0.08], [0.43, -0.08], [1, 0.08]),
    hinge('steam', [0, -0.12], [0.31, 0.09], [0.69, -0.17], [1, -0.12]),
    hinge('jab', [0, -0.29], [0.55, -0.63], [1, -0.29]),
    hinge('hook', [0, -0.38], [0.42, 0.01], [1, -0.38]),
  ],
  near: [
    across('jab', [0, 0], [0.27, 13, SNAP], [0.53, -22], [0.8, 6], [1, -19]),
    hinge('jab', [0, 0], [0.35, -0.37, SNAP], [0.54, 0.52], [1, 0.14]),
    hinge('hook', [0, 0], [0.38, 0.52], [0.72, -0.59], [1, 0.23]),
    hinge('steam', [0, 0], [0.27, 0.27], [0.61, -0.16], [1, 0.22]),
    heave('sting', [0, -7], [0.34, -13], [1, -2]),
  ],
};

/** Brass section. Tuba blows a kiss, seal squeezes a horn and the bee starts a fistfight. */
export const BRASS_BAND = { tuba, flaps, bumble };
