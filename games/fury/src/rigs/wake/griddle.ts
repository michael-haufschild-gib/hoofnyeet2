import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT } from '../pony-keys';

const zombieBurger: PlayerPlan = {
  id: 'zombieburger',
  facing: -1,
  cycle: { stride: 148 },
  contact: ['tongue', -34, 2],
  crown: ['bun', 0, -22],
  joints: [
    ['patty', 'root', 1, 4, 28, 80, 0],
    ['cheese', 'patty', 1, 0, -24, 82, 1],
    ['bun', 'cheese', 0, 0, -27, 84, 2],
    ['snout', 'bun', 2, -26, 21, 41, 4],
    ['tongue', 'cheese', 3, -19, 10, 47, 3, [245, 143]],
  ],
  run: [
    springboard(14),
    hinge('patty', [0, 0.01], [0.42, -0.09], [0.78, 0.07], [1, 0.01]),
    heave('cheese', [0, 4], [0.15, 5], [0.55, -4], [0.94, 6], [1, 4]),
    across('cheese', [0, -1], [0.3, 4], [0.62, -5], [1, -1]),
    hinge('bun', [0, -0.08], [0.26, 0.09], [0.7, -0.21], [1, -0.08]),
    heave('bun', [0, 4], [0.2, 6], [0.64, -5], [1, 4]),
    hinge('snout', [0, 0.18], [0.44, -0.15], [0.76, 0.16], [1, 0.18]),
    hinge(
      'tongue',
      [0, -0.17],
      [0.31, 0.17],
      [0.64, -0.3],
      [0.84, -0.08],
      [1, -0.17],
    ),
  ],
  near: [
    across('tongue', [0, 0], [0.32, 9, OVERSHOOT], [0.71, -6], [1, -5]),
    hinge('tongue', [0, 0], [0.33, -0.17], [0.72, 0.12], [1, -0.08]),
    heave('snout', [0, 0], [0.36, 2], [0.7, -2], [1, -1]),
    across('bun', [0, 0], [0.4, 6], [0.71, -6], [1, -3]),
    hinge('bun', [0, 0], [0.52, 0.11], [1, -0.14]),
  ],
};

const shakes: PlayerPlan = {
  id: 'shakes',
  facing: -1,
  cycle: { stride: 159 },
  contact: ['fist', -22, -15],
  crown: ['cream', 4, -32],
  joints: [
    ['cup', 'root', 0, 0, 0, 64, 3],
    ['cream', 'cup', 1, 1, -25, 57, 5, [144, 224]],
    ['fist', 'cup', 2, -17, 5, 34, 2, [241, 223], -0.21],
    ['guard', 'cup', 2, 18, 2, -36, 4, [241, 223]],
    ['skate', 'root', 3, -9, 22, 33, 1, [196, 68], -0.22],
    ['brake', 'root', 3, 13, 22, 33, 0, [196, 68], -0.22, FAR_LIMB],
  ],
  run: [
    ...tread('skate', 'brake', -0.15, -8, 5, 1, -2),
    hinge('cup', [0, -0.09], [0.47, 0.16], [0.82, -0.13], [1, -0.09]),
    heave('cup', [0, 0], [0.14, 2], [0.44, -2], [0.69, 1], [1, 0]),
    hinge(
      'cream',
      [0, 0.17],
      [0.23, -0.14],
      [0.5, 0.13],
      [0.79, -0.17],
      [1, 0.17],
    ),
    across('cream', [0, 3], [0.22, -4], [0.55, 5], [0.83, -2], [1, 3]),
    hinge('fist', [0, -0.28], [0.46, 0.29], [0.86, -0.33], [1, -0.28]),
    hinge('guard', [0, 0.36], [0.52, -0.41], [0.76, 0.58], [1, 0.36]),
  ],
  near: [
    hinge('fist', [0, 0], [0.26, 0.16], [0.64, -0.43], [1, -0.22]),
    across('fist', [0, 0], [0.29, 3], [0.63, -3], [1, -2]),
    hinge('guard', [0, 0], [0.39, 0.38], [0.65, -0.76], [1, -0.42]),
    hinge('cream', [0, 0], [0.37, 0.14], [0.83, -0.11], [1, 0]),
    heave('cream', [0, 0], [0.45, 2], [0.78, -2], [1, 1]),
  ],
};

const blackPudding: PlayerPlan = {
  id: 'blackpudding',
  facing: -1,
  cycle: { stride: 162 },
  contact: ['tray', -44, 5],
  crown: ['sausage', 2, -49],
  joints: [
    ['tray', 'root', 2, 0, 18, 104, 4],
    ['bag', 'tray', 0, 4, -15, 76, 2],
    ['sausage', 'bag', 1, -8, -1, 72, 3, [145, 214]],
    ['caster', 'root', 3, -25, 30, 22, 0, [144, 60]],
    ['wheel', 'root', 3, 29, 30, -22, 1, [144, 60]],
  ],
  run: [
    hinge('tray', [0, 0.05], [0.43, -0.05], [0.78, 0.07], [1, 0.05]),
    heave('tray', [0, 0], [0.26, -2], [0.47, 1], [0.79, -1], [1, 0]),
    hinge(
      'caster',
      [0, 0.14],
      [0.27, -0.17],
      [0.51, 0.2],
      [0.84, -0.13],
      [1, 0.14],
    ),
    hinge('wheel', [0, -0.18], [0.31, 0.17], [0.62, -0.14], [1, -0.18]),
    hinge('bag', [0, -0.07], [0.4, 0.12], [0.86, -0.09], [1, -0.07]),
    hinge('sausage', [0, -0.22], [0.34, 0.12], [0.73, -0.3], [1, -0.22]),
    heave('sausage', [0, -4], [0.33, 4, HEAVE], [0.6, -5], [0.9, 2], [1, -4]),
  ],
  near: [
    across('sausage', [0, 0], [0.31, 9], [0.71, -5], [1, -3]),
    heave('sausage', [0, 0], [0.37, 6], [0.73, -7], [1, 2]),
    hinge('sausage', [0, 0], [0.33, 0.24], [0.72, -0.33], [1, -0.31]),
    hinge('bag', [0, 0], [0.33, -0.11], [0.66, 0.1], [1, -0.02]),
  ],
};

/** A burger tastes the air, a shake boxes on skates and a blood sausage sits up at its own wake. */
export const GRIDDLE = { zombieBurger, shakes, blackPudding };
