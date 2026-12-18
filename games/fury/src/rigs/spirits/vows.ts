import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const pantaloons: PlayerPlan = {
  id: 'pantaloons',
  facing: -1,
  contact: ['waist', -29, 1],
  cycle: { period: 0.69 },
  joints: [
    ['waist', 'root', 0, 0, -2, 94, 3],
    ['pout', 'waist', 2, -8, 0, 52, 4],
    ['bow', 'waist', 3, 9, -21, 43, 5],
    ['lace', 'waist', 1, -19, 12, 44, 2, [182, 66]],
    ['frill', 'waist', 1, 13, 14, -46, 1, [182, 66]],
  ],
  run: [
    heave('waist', [0, -7], [0.35, 0], [0.84, -12], [1, -7]),
    hinge('waist', [0, -0.13], [0.53, 0.14], [1, -0.13]),
    hinge('lace', [0, 0.29], [0.49, -0.53], [0.78, 0.51], [1, 0.29]),
    hinge('frill', [0, 0.13], [0.32, -0.32], [0.64, 0.39], [1, 0.13]),
    hinge('bow', [0, 0.33], [0.42, -0.15], [0.77, 0.36], [1, 0.33]),
    heave('pout', [0, 1], [0.42, -3], [0.79, 3], [1, 1]),
  ],
  near: [
    across('pout', [0, 5], [0.57, -6], [0.78, 1], [1, -6]),
    hinge('pout', [0, 0.13], [0.46, -0.21], [1, 0.19]),
    hinge('bow', [0, 0], [0.53, -0.47], [1, 0.2]),
  ],
};

const bride: PlayerPlan = {
  id: 'bride',
  facing: -1,
  contact: ['gown', -25, 3],
  muzzle: ['point', -39, -3],
  cycle: { period: 0.65 },
  joints: [
    ['gown', 'root', 0, 2, 8, 79, 2],
    ['veil', 'gown', 1, -13, -22, 76, 3, [163, 188]],
    ['point', 'gown', 2, -11, 3, 76, 4, [237, 145], -0.45],
    ['slipper', 'root', 3, -12, 18, 37, 1, [205, 63]],
    ['satin', 'root', 3, 13, 18, 36, 0, [205, 63], 0, 0xc9b8eaff],
  ],
  run: [
    hinge('gown', [0, -0.04], [0.56, 0.06], [1, -0.04]),
    heave('gown', [0, 0], [0.24, -4], [0.49, 1], [0.76, -4], [1, 0]),
    hinge('veil', [0, 0.05], [0.47, -0.12], [0.77, 0.14], [1, 0.05]),
    hinge('point', [0, 0.21], [0.49, -0.09], [0.77, 0.16], [1, 0.21]),
    heave('slipper', [0, 0], [0.31, -8], [0.51, 1], [1, 0]),
    heave('satin', [0, 1], [0.43, 0], [0.76, -8], [1, 1]),
  ],
  near: [
    across('veil', [0, 2], [0.59, -3], [1, -6]),
    hinge('point', [0, 0], [0.53, 0.14], [1, 0.33]),
  ],
  reaction: [
    hinge('point', [0, 0], [0.28, -0.09], [0.68, 0.27, HEAVE], [1, 0.55]),
    across('point', [0, 0], [0.31, 5, SNAP], [0.79, -19], [1, -23]),
    heave('point', [0, 0], [0.38, 2], [0.78, -3], [1, -4]),
    hinge('veil', [0, 0], [0.54, 0.23], [1, -0.19]),
    hinge('gown', [0, 0], [0.36, 0.1], [1, -0.08]),
  ],
};

const bouquet: PlayerPlan = {
  id: 'bouquet',
  facing: -1,
  contact: ['petals', -20, 4],
  cycle: { period: 0.47 },
  joints: [
    ['ribbon', 'root', 0, 1, 3, 93, 1],
    ['petals', 'ribbon', 1, -12, -8, 65, 2],
    ['bite', 'petals', 2, 3, -9, 56, 4, [166, 157]],
    ['slobber', 'petals', 3, 4, 0, 44, 3, [208, 66]],
  ],
  run: [
    hinge('ribbon', [0, 0.07], [0.48, -0.11], [1, 0.07]),
    hinge('petals', [0, -0.19], [0.64, 0.21], [1, -0.19]),
    hinge('bite', [0, 0.13], [0.48, -0.19, HEAVE], [0.77, 0.18], [1, 0.13]),
    heave('bite', [0, 6], [0.45, -4, HEAVE], [0.69, 8], [1, 6]),
    hinge('slobber', [0, 0.54], [0.26, -0.26], [0.68, 0.72], [1, 0.54]),
  ],
  near: [
    across('petals', [0, 1], [0.6, -3], [1, 0]),
    heave('bite', [0, 1], [0.47, 4, OVERSHOOT], [1, -7]),
    hinge('slobber', [0, 0], [0.62, 0.32], [1, -0.42]),
  ],
};

/** Dainty steps, an accusation and a bridal bouquet that catches you. */
export const VOWS = { pantaloons, bride, bouquet };
