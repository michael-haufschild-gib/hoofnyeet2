import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const grand: PlayerPlan = {
  id: 'grand',
  facing: -1,
  contact: ['keys', -51, 8],
  cycle: { stride: 132 },
  joints: [
    ['keys', 'root', 0, 0, -1, 122, 2],
    ['lid', 'keys', 1, -36, -20, 83, 1, [37, 226]],
    ['leg', 'root', 2, -39, 13, 41, 1, [125, 35]],
    ['stand', 'root', 2, 37, 13, -41, 1, [125, 35]],
    ['caster', 'root', 3, 8, 16, 37, 0, [151, 42], 0, FAR_LIMB],
  ],
  run: [
    heave('keys', [0, 0], [0.23, -5], [0.41, 1], [0.73, -3], [1, 0]),
    hinge('keys', [0, -0.04], [0.44, 0.06], [1, -0.04]),
    hinge('lid', [0, 0.57], [0.39, -0.14, HEAVE], [0.74, 0.67], [1, 0.57]),
    hinge('leg', [0, -0.22], [0.48, 0.24], [1, -0.22]),
    hinge('stand', [0, 0.19], [0.48, -0.26], [1, 0.19]),
    hinge('caster', [0, 0.13], [0.25, -0.19], [0.6, 0.24], [1, 0.13]),
    across('caster', [0, 2], [0.41, 11], [0.82, -4], [1, 2]),
  ],
  near: [
    across('root', [0, 0], [0.61, 1], [0.84, 7], [1, 5]),
    hinge(
      'lid',
      [0, 0],
      [0.35, 0.15, SNAP],
      [0.59, -0.32, HEAVE],
      [0.91, 0.23],
      [1, 0.09],
    ),
    across('keys', [0, 0], [0.39, 4, SNAP], [0.8, -6], [1, -2]),
    heave('keys', [0, 0], [0.33, 3], [0.59, -3], [1, 2]),
  ],
};

const chandelier: PlayerPlan = {
  id: 'chandelier',
  facing: -1,
  contact: ['brass', -41, 1],
  cycle: { period: 1.03 },
  joints: [
    ['chain', 'root', 3, 7, -91, 79, 0, [148, 42]],
    ['brass', 'chain', 0, 0, 75, 103, 3],
    ['taper', 'brass', 1, -40, -5, 44, 2, [144, 230]],
    ['wick', 'brass', 1, 40, -5, 48, 2, [144, 230]],
    ['glass', 'brass', 2, 0, 21, 40, 1, [144, 33]],
    ['cut', 'brass', 2, -36, 13, 29, 1, [144, 33]],
    ['gem', 'brass', 2, 36, 13, 29, 1, [144, 33]],
  ],
  run: [
    hinge('chain', [0, -0.13], [0.51, 0.36], [1, -0.13]),
    hinge('brass', [0, 0.25], [0.36, -0.24], [0.7, 0.15], [1, 0.25]),
    hinge('taper', [0, -0.11], [0.28, 0.42], [0.61, -0.36], [1, -0.11]),
    hinge('wick', [0, 0.09], [0.38, -0.24], [0.72, 0.48], [1, 0.09]),
    hinge(
      'glass',
      [0, 0.22],
      [0.31, -0.13],
      [0.56, 0.4],
      [0.82, -0.33],
      [1, 0.22],
    ),
    hinge('cut', [0, 0.66], [0.41, -0.31], [0.8, -0.64], [1, 0.66]),
    hinge('gem', [0, -0.63], [0.29, 0.51], [0.67, -0.17], [1, -0.63]),
  ],
  near: [
    hinge('chain', [0, 0], [0.34, 0.04], [0.64, 0], [1, -0.09]),
    heave('chain', [0, 0], [0.48, -5], [1, 4]),
    hinge('taper', [0, 0], [0.44, 0.19], [1, -0.14]),
    hinge('wick', [0, 0], [0.56, -0.12], [1, 0.22]),
    hinge('glass', [0, 0], [1, 0.41]),
  ],
};

const mask: PlayerPlan = {
  id: 'mask',
  facing: -1,
  contact: ['smile', -32, -8],
  cycle: { period: 0.9 },
  joints: [
    ['cord', 'root', 2, 0, -20, 111, 0],
    ['smile', 'cord', 0, -17, 12, 79, 3, [154, 164]],
    ['sob', 'cord', 1, 28, -1, 68, 1],
    ['tear', 'sob', 3, 4, -3, 28, 2, [144, 36]],
  ],
  run: [
    heave('cord', [0, 6], [0.42, -6], [0.7, 8], [1, 6]),
    hinge('cord', [0, 0.21], [0.52, -0.32], [1, 0.21]),
    heave('smile', [0, 9], [0.37, -14], [0.81, 4], [1, 9]),
    hinge('smile', [0, -0.21], [0.52, 0.19], [1, -0.21]),
    heave('sob', [0, -12], [0.46, 19], [1, -12]),
    hinge('sob', [0, -0.28], [0.55, 0.23], [1, -0.28]),
    heave('tear', [0, 0, HEAVE], [0.73, 23, SNAP], [1, 0]),
    hinge('tear', [0, 0.17], [0.4, -0.42], [0.7, 0.06], [1, 0.17]),
  ],
  near: [
    across('smile', [0, 0], [0.51, 9, OVERSHOOT], [1, -14]),
    across('sob', [0, 0], [0.48, -9], [1, 5]),
    hinge('tear', [0, 0], [0.72, -0.48], [1, -0.1]),
  ],
};

/** A lid slams on the run. Every jewel swings on its own chain. Comedy laughs at a single tear. */
export const ENCORE = { grand, chandelier, mask };
