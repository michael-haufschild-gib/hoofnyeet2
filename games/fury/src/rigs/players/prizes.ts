import type { Timeline } from '../../../../../packages/rig/src/index';
import { across, heave, hinge, reveal, type CastJoint } from '../joints';
import { SNAP } from '../pony-keys';
import type { PlayerPlan } from './repertory';

const BOUNCE = heave(
  'root',
  [0, 0],
  [0.08, 3],
  [0.36, -18],
  [0.62, -20],
  [0.94, 0],
  [1, 0],
);

function teller(
  id: 'piggy' | 'biggles' | 'brunnhilde',
  extras: CastJoint[],
  loose: Timeline[],
): PlayerPlan {
  return {
    id,
    facing: -1,
    joints: [
      ['bank', 'root', [0, 1, 2], 0, -3, 106, 1],
      ['change', 'bank', [null, 3], 2, -44, 32, 0],
      ...extras,
    ],
    cycle: { period: id === 'biggles' ? 0.32 : 0.43 },
    contact: ['bank', -30, 9],
    run: [
      BOUNCE,
      hinge('bank', [0, -0.08], [0.28, 0.14], [0.8, -0.1], [1, -0.08]),
      ...loose,
    ],
    near: [hinge('root', [0, 0], [0.5, 0.14], [1, -0.06])],
    reaction: [
      reveal('bank', [0, 0], [0.1, 1], [0.78, 2]),
      reveal('change', [0, null], [0.12, 3]),
      hinge('change', [0, 0], [1, Math.PI * 3]),
      heave('change', [0, 12], [0.23, -16], [0.4, 8], [0.75, -27], [1, 8]),
      across('change', [0, -6], [0.3, 0], [0.7, 13], [1, -2]),
    ],
  };
}

/** From smug to screaming to chipped porcelain, with loose change trying to escape. */
export const BANKS = {
  piggy: teller(
    'piggy',
    [['stilts', 'bank', 4, 3, 28, 62, -1, [144, 45]]],
    [
      hinge('stilts', [0, -0.1], [0.32, 0.19], [0.82, -0.14], [1, -0.1]),
      heave('stilts', [0, -20], [0.38, -8], [0.6, 0], [0.94, -19], [1, -20]),
    ],
  ),
  biggles: teller(
    'biggles',
    [
      ['wing', 'bank', 4, 22, 6, 38, 3, [58, 225]],
      ['scarf', 'bank', 5, 20, 2, 76, 0, [52, 151]],
    ],
    [
      hinge(
        'wing',
        [0, -0.27],
        [0.27, 0.59],
        [0.52, -0.42],
        [0.83, 0.48],
        [1, -0.27],
      ),
      hinge('scarf', [0, 0.18], [0.4, -0.38], [0.7, -0.1], [1, 0.18]),
    ],
  ),
  brunnhilde: teller(
    'brunnhilde',
    [
      ['plait', 'bank', 4, 31, -17, 52, 2, [172, 29], -0.28],
      ['note', 'bank', [null, 5], -19, -12, 26, 3],
    ],
    [
      hinge('plait', [0, 0.33], [0.54, -0.93], [1, 0.33]),
      reveal('note', [0, null], [0.22, 5], [0.8, null]),
      across('note', [0, -2], [0.78, -47], [1, -2]),
      heave('note', [0, 8], [0.47, 0], [0.78, -24], [1, 8]),
    ],
  ),
} as const;

function teeth(blue: boolean): PlayerPlan {
  const suck = blue ? -6 : -1;
  return {
    id: blue ? 'frenchie' : 'braces',
    facing: -1,
    joints: [
      ['chin', 'root', 1, 1, 28, 87, 1],
      ['nose', 'chin', 0, 0, -25, 86, 2],
      ['eyes', 'nose', 2, -5, -15, blue ? 61 : 51, 3, [144, 211]],
      [
        'tongue',
        'chin',
        3,
        -18,
        blue ? -17 : -13,
        blue ? 59 : 43,
        4,
        blue ? [232, 81] : [212, 137],
      ],
      ['key', 'chin', 4, 28, -14, 37, 0, [35, 144]],
    ],
    contact: ['chin', -30, -8],
    cycle: { stride: blue ? 104 : 99 },
    run: [
      BOUNCE,
      hinge('chin', [0, 0.04], [0.35, -0.08], [1, 0.04]),
      hinge('nose', [0, 0], [0.27, 0.18], [0.59, 0.03], [0.8, 0.1], [1, 0]),
      heave('nose', [0, 1, SNAP], [0.24, -9], [0.54, 2], [0.76, -3], [1, 1]),
      hinge('eyes', [0, -0.12], [0.42, 0.14], [1, -0.12]),
      hinge('key', [0, 0.64], [0.52, -0.51], [1, 0.64]),
      hinge('tongue', [0, -0.12], [0.4, 0.24], [0.68, -0.16], [1, -0.12]),
    ],
    near: [
      across('eyes', [0, 4], [0.6, -6], [1, -9]),
      across('tongue', [0, 10], [0.63, -7], [1, suck]),
      heave('nose', [0, 0], [0.85, -6], [1, -3]),
      hinge('root', [0, 0], [1, -0.14]),
    ],
  };
}

/** One winds up for a peck, the other has brought a tongue. */
export const DENTURES = { braces: teeth(false), frenchie: teeth(true) };

/** The holes tumble, the eyeballs stay upright, the tongue tries to keep up. */
export const BOWLER: PlayerPlan = {
  id: 'gutter',
  facing: -1,
  contact: ['root', -36, 1],
  joints: [
    ['ball', 'root', 0, -5, -7, 85, 2],
    ['panic', 'root', 1, -17, -5, 68, 3],
    ['drool', 'panic', 4, 6, 12, 44, 4, [144, 41], 0.36],
    ['fire', 'root', 3, 9, -11, 95, 0, [32, 156]],
    ['left', 'root', 2, -29, 22, 32, 1, [186, 42]],
    ['right', 'root', 2, 14, 22, 32, 1, [186, 42]],
  ],
  cycle: { stride: 236 },
  run: [
    hinge('ball', [0, 0, 'linear'], [1, -Math.PI * 2]),
    hinge(
      'fire',
      [0, 0.12],
      [0.27, -0.24],
      [0.47, 0.08],
      [0.75, -0.06],
      [1, 0.12],
    ),
    hinge(
      'drool',
      [0, -0.34],
      [0.25, 0.31],
      [0.56, -0.57],
      [0.78, 0.11],
      [1, -0.34],
    ),
    heave('panic', [0, 1], [0.33, -3], [1, 1]),
    hinge('left', [0, 0.8], [0.25, -0.6], [0.5, 0.8], [0.75, -0.6], [1, 0.8]),
    hinge('right', [0, -0.6], [0.25, 0.8], [0.5, -0.6], [0.75, 0.8], [1, -0.6]),
    heave('root', [0, 1], [0.26, -5], [0.49, 1], [0.74, -5], [1, 1]),
  ],
  near: [
    across('fire', [0, -21], [0.65, -6], [1, 5]),
    heave('fire', [0, 1], [1, -4]),
    hinge('panic', [0, 0], [1, 0.24]),
  ],
};

/** A panicking flightless tenpin. */
export const SKITTLE: PlayerPlan = {
  id: 'pullet',
  facing: -1,
  contact: ['pin', -13, 16],
  cycle: { stride: 84 },
  joints: [
    ['pin', 'root', 0, 0, -7, 99, 2],
    ['face', 'pin', 1, -2, 13, 43, 3],
    ['wing', 'pin', 2, -12, 6, 38, 1, [244, 255]],
    ['tip', 'pin', 2, 12, 6, -38, 1, [244, 255]],
    ['left', 'pin', 3, -8, 38, 21, 0, [123, 47]],
    ['right', 'pin', 3, 8, 38, 21, 0, [123, 47]],
  ],
  run: [
    hinge('pin', [0, -0.07], [0.42, 0.09], [1, -0.07]),
    heave('pin', [0, -5], [0.2, 0], [0.5, -6], [0.75, 1], [1, -5]),
    hinge(
      'wing',
      [0, -0.57],
      [0.28, 0.31],
      [0.53, -0.83],
      [0.77, 0.44],
      [1, -0.57],
    ),
    hinge(
      'tip',
      [0, 0.42],
      [0.28, -0.26],
      [0.53, 0.68],
      [0.77, -0.2],
      [1, 0.42],
    ),
    hinge('left', [0, 0.9], [0.46, -0.8], [1, 0.9]),
    hinge('right', [0, -0.8], [0.46, 0.9], [1, -0.8]),
  ],
  near: [
    across('face', [0, 0], [0.13, 7], [0.27, -4], [1, -3]),
    hinge('face', [0, 0], [0.35, 0.14], [1, -0.1]),
    hinge('pin', [0, 0], [0.33, 0.22], [1, 0.12]),
  ],
};
