import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT } from '../pony-keys';

const lastLight: PlayerPlan = {
  id: 'lastlight',
  facing: -1,
  cycle: { stride: 151 },
  contact: ['brass', -38, -2],
  crown: ['wax', -8, -73],
  joints: [
    ['brass', 'root', 2, 5, 30, 91, 1],
    ['wax', 'brass', 0, -11, -3, 77, 2, [122, 267]],
    ['flame', 'wax', 1, 0, -65, 46, 0, [44, 146], -1.22],
    ['left', 'wax', 3, -13, -19, 31, 3, [201, 212], -0.47],
    ['right', 'wax', 3, 11, -18, -37, 4, [201, 212], 0.53],
  ],
  run: [
    springboard(12),
    hinge('brass', [0, -0.1], [0.31, 0.14], [0.74, -0.12], [1, -0.1]),
    hinge('wax', [0, 0.03], [0.24, -0.18], [0.59, 0.16], [1, 0.03]),
    hinge('flame', [0, 0.19], [0.3, -0.28], [0.62, 0.3], [1, 0.19]),
    hinge('left', [0, 0.17], [0.35, -0.12], [0.76, 0.24], [1, 0.17]),
    hinge('right', [0, -0.16], [0.37, 0.18], [0.82, -0.21], [1, -0.16]),
  ],
  near: [
    hinge('flame', [0, 0], [0.29, -0.25], [0.77, 0.86], [1, 0.57]),
    hinge('left', [0, 0], [0.31, -0.4], [0.67, 0.97], [1, 0.56]),
    hinge('right', [0, 0], [0.38, 0.31], [0.72, -1.19], [1, -0.69]),
    heave('left', [0, 0], [0.38, 3], [0.68, -10], [1, -7]),
    heave('right', [0, 0], [0.42, 4], [0.71, -8], [1, -6]),
    hinge('wax', [0, 0], [0.37, -0.08], [0.78, 0.17], [1, 0.05]),
  ],
};

const deadRinger: PlayerPlan = {
  id: 'deadringer',
  facing: -1,
  cycle: { period: 0.63 },
  contact: ['clapper', -13, 33],
  crown: ['brass', -1, -37],
  joints: [
    ['brass', 'root', 0, 3, -18, 81, 2],
    ['bow', 'brass', 3, 3, -22, 54, 3, [90, 112], -0.18],
    ['wing', 'brass', 2, 17, -5, 53, 1, [60, 223]],
    ['far', 'brass', 2, -15, -8, -48, 0, [63, 214], 0.19, FAR_LIMB],
    ['clapper', 'brass', 1, -8, 11, 58, 4, [168, 29], 0.19],
  ],
  run: [
    heave('brass', [0, 3], [0.31, 5], [0.63, -6], [1, 3]),
    hinge('brass', [0, -0.13], [0.37, 0.19], [0.78, -0.22], [1, -0.13]),
    hinge('clapper', [0, 0.17], [0.21, -0.17], [0.6, 0.28], [1, 0.17]),
    hinge('wing', [0, -0.25], [0.48, 0.71], [0.83, -0.4], [1, -0.25]),
    hinge('far', [0, 0.31], [0.54, -0.65], [0.91, 0.38], [1, 0.31]),
    hinge('bow', [0, 0.11], [0.26, -0.24], [0.7, 0.17], [1, 0.11]),
  ],
  near: [
    hinge('brass', [0, 0], [0.31, 0.19], [0.68, -0.27], [1, 0.03]),
    hinge('clapper', [0, 0], [0.34, -0.24], [0.73, 0.48], [1, 0.17]),
    heave('clapper', [0, 0], [0.31, -5, HEAVE], [0.65, 2], [1, 1]),
    hinge('bow', [0, 0], [0.41, 0.33], [0.79, -0.39], [1, 0.16]),
  ],
};

const solarFlare: PlayerPlan = {
  id: 'solarflare',
  facing: -1,
  cycle: { stride: 104 },
  contact: ['star', -27, -6],
  crown: ['topper', 8, -30],
  joints: [
    ['star', 'root', 0, 0, -6, 78, 2],
    ['topper', 'star', 1, 8, -21, 58, 3, [112, 177], -0.14],
    ['whiskers', 'star', 2, -12, 9, 59, 4, [144, 132]],
    ['shoe', 'root', 3, 12, 12, 40, 1, [226, 47], -0.31],
    ['boot', 'root', 3, -3, 12, 40, 0, [226, 47], -0.31, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.51, -8, 12, 7, -5),
    heave('star', [0, -4], [0.16, 3], [0.49, -4], [0.68, 2], [1, -4]),
    hinge('star', [0, -0.11], [0.38, 0.11], [0.78, -0.13], [1, -0.11]),
    hinge('topper', [0, 0.09], [0.34, -0.19], [0.72, 0.16], [1, 0.09]),
    heave('topper', [0, -2], [0.25, 1], [0.64, -5], [1, -2]),
    hinge('whiskers', [0, 0.04], [0.37, -0.14], [0.79, 0.11], [1, 0.04]),
  ],
  near: [
    hinge('whiskers', [0, 0], [0.22, -0.26], [0.84, 3.43], [1, Math.PI]),
    hinge('topper', [0, 0], [0.28, -0.12], [0.66, 0.51], [1, 0.25]),
    across('topper', [0, 0], [0.34, -3, OVERSHOOT], [0.78, 9], [1, 7]),
    hinge('star', [0, 0], [0.3, 0.11], [0.65, -0.17], [1, -0.06]),
  ],
};

/** A candle shielding its eyes, a human clapper and a sun turning its moustache upside down. */
export const BLACKTIE = { lastLight, deadRinger, solarFlare };
