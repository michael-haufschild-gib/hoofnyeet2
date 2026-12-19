import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard } from '../players/steps';
import { HEAVE, OVERSHOOT } from '../pony-keys';

const grief: PlayerPlan = {
  id: 'grief',
  facing: -1,
  cycle: { stride: 144 },
  contact: ['sob', -27, 1],
  crown: ['heart', -10, -44],
  joints: [
    ['heart', 'root', 0, 7, -5, 83, 2],
    ['sob', 'heart', 1, -16, 5, 72, 3, [163, 162]],
    ['tissue', 'heart', 2, -4, -25, 42, 4, [95, 229]],
    ['foot', 'root', 3, -10, 13, 41, 1, [122, 49]],
    ['far', 'root', 3, 17, 13, 41, 0, [122, 49], 0, FAR_LIMB],
  ],
  run: [
    springboard(11),
    heave('heart', [0, -2], [0.16, 3], [0.58, -4], [1, -2]),
    hinge('heart', [0, 0.12], [0.34, -0.08], [0.71, 0.16], [1, 0.12]),
    hinge(
      'foot',
      [0, 0.04],
      [0.17, -0.14],
      [0.54, 0.84],
      [0.84, 0.22],
      [1, 0.04],
    ),
    hinge('far', [0, -0.22], [0.22, 0.2], [0.64, -0.81], [1, -0.22]),
    heave('sob', [0, -1], [0.23, 4], [0.53, -2], [0.78, 2], [1, -1]),
    hinge('sob', [0, 0.17], [0.51, -0.13], [1, 0.17]),
    hinge('tissue', [0, 0.06], [0.27, 0.36], [0.62, -0.23], [1, 0.06]),
  ],
  near: [
    hinge(
      'tissue',
      [0, 0],
      [0.19, 0.27],
      [0.51, -1.94],
      [0.64, -1.77],
      [0.94, 0.25],
      [1, 0.12],
    ),
    heave('tissue', [0, 0], [0.19, -5], [0.58, 7], [0.89, -4], [1, 0]),
    hinge('sob', [0, 0], [0.48, -0.19], [0.78, 0.26], [1, 0.09]),
    across('sob', [0, 0], [0.43, 4], [0.76, -4], [1, -3]),
  ],
};

const familyJewels: PlayerPlan = {
  id: 'familyjewels',
  facing: -1,
  cycle: { stride: 157 },
  contact: ['velvet', -41, 1],
  crown: ['lid', -23, -58],
  joints: [
    ['velvet', 'root', 0, 0, 19, 102, 1],
    ['lid', 'velvet', 1, 30, -21, 94, 0, [212, 213]],
    ['left', 'velvet', 2, -19, -27, 55, 2],
    ['right', 'velvet', 3, 14, -26, 57, 3],
  ],
  run: [
    hinge('velvet', [0, -0.16], [0.47, 0.14], [1, -0.16]),
    heave('velvet', [0, 2], [0.49, -1], [1, 2]),
    hinge('lid', [0, -0.02], [0.34, 0.12], [0.77, -0.08], [1, -0.02]),
    hinge('left', [0, -0.23], [0.38, 0.21], [0.72, -0.31], [1, -0.23]),
    hinge('right', [0, 0.21], [0.51, -0.26], [0.88, 0.27], [1, 0.21]),
    heave('left', [0, 2], [0.23, -6], [0.62, 5], [1, 2]),
    heave('right', [0, -3], [0.41, 4], [0.78, -6], [1, -3]),
  ],
  near: [
    hinge('lid', [0, 0], [0.24, 0.14], [0.62, -0.38], [0.93, 0.01], [1, -0.03]),
    heave('left', [0, 0], [0.36, -5, HEAVE], [0.6, 9], [0.91, -3], [1, -4]),
    heave('right', [0, 0], [0.39, 5], [0.71, -11], [1, 2]),
    hinge('left', [0, 0], [0.53, 0.41], [0.75, -0.16], [1, -0.04]),
    hinge('right', [0, 0], [0.42, -0.27], [0.7, 0.27], [1, -0.1]),
  ],
};

const brainDrain: PlayerPlan = {
  id: 'braindrain',
  facing: -1,
  cycle: { stride: 278 },
  contact: ['brain', -31, -6],
  crown: ['brain', 4, -35],
  joints: [
    ['pram', 'root', 0, 2, -2, 111, 1],
    ['brain', 'pram', 1, -13, -6, 75, 4, [154, 180]],
    ['fist', 'brain', 3, -11, 12, 25, 5],
    ['grip', 'pram', 3, -1, 6, 24, 6],
    ['axle', 'root', 2, -31, 27, 32, 0, [144, 144], 0.29, FAR_LIMB],
    ['front', 'root', 2, -10, 29, 39, 2],
    ['rear', 'root', 2, 30, 29, 39, 3, [144, 144], 1.54],
  ],
  run: [
    hinge('front', [0, 0, 'linear'], [1, -2 * Math.PI]),
    hinge('rear', [0, 0, 'linear'], [1, -2 * Math.PI]),
    hinge('axle', [0, 0, 'linear'], [1, -2 * Math.PI]),
    hinge('pram', [0, 0.06], [0.28, -0.04], [0.64, 0.07], [1, 0.06]),
    heave('pram', [0, -2], [0.16, 1], [0.44, -2], [0.67, 1], [1, -2]),
    hinge('brain', [0, -0.1], [0.26, 0.12], [0.59, -0.16], [1, -0.1]),
    heave('brain', [0, 1], [0.39, -4], [0.74, 3], [1, 1]),
    hinge('grip', [0, 0.1], [0.42, -0.2], [0.77, 0.09], [1, 0.1]),
  ],
  near: [
    across('fist', [0, 0], [0.33, 3], [0.54, -2], [0.9, 0], [1, 0]),
    heave(
      'fist',
      [0, 0],
      [0.39, -17],
      [0.55, -21, OVERSHOOT],
      [0.93, 0],
      [1, 0],
    ),
    hinge('fist', [0, 0], [0.38, 0.76], [0.57, 0.44], [0.89, 0], [1, 0]),
    hinge('brain', [0, 0], [0.33, -0.16], [0.6, 0.19], [1, -0.13]),
    across('brain', [0, 0], [0.38, 4], [0.71, -4], [1, -2]),
  ],
};

/** An artery wipes away tears, one heir pops up when the other ducks, and a brain polishes its specs. */
export const NEXTOFKIN = { grief, familyJewels, brainDrain };
