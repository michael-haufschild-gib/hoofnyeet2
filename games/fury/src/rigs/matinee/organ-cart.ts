import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge } from '../joints';
import type { HeadlinerPlan } from '../headliners/joints';
import { stretch } from './shape';

/** An organ grinder who grinds up organs. His parasol doubles as a blindfold. */
export const ORGAN_CART: HeadlinerPlan = {
  id: 'organ-cart',
  front: 1,
  joints: [
    ['tub', 'root', 0, -19, -98, 250, 1],
    ['grin', 'tub', 1, 33, -48, 163, 2, [145, 228]],
    ['blinders', 'grin', 2, 18, -153, 216, 3],
    ['drive', 'root', 3, 44, -54, 113, 4],
    ['caster', 'root', 3, -50, -37, 78, 0],
    ['crank', 'tub', 4, -9, 10, 91, 5, [61, 201]],
  ],
  feed: ['grin', 15, -39],
  flank: ['tub', 112, 1],
  period: 1.12,
  idle: [
    hinge('crank', [0, 0], [0.28, 0.38], [0.46, -0.11], [0.72, 0.13], [1, 0]),
    hinge('tub', [0, -0.04], [0.55, 0.03], [1, -0.04]),
    heave('grin', [0, 4], [0.3, -3], [0.45, 0], [0.68, -5], [1, 4]),
    hinge('blinders', [0, 0.05], [0.36, -0.09], [0.88, 0.05], [1, 0.05]),
  ],
  wear: [
    hinge('blinders', [0, -0.18], [0.34, -0.13], [0.7, -0.29], [1, -0.18]),
    heave('blinders', [0, 13], [0.46, 7], [1, 13]),
    hinge('grin', [0, 0.1], [0.34, 0], [1, 0.1]),
    across('drive', [0, -6], [0.44, 5], [1, -6]),
  ],
  pitch: [
    hinge(
      'crank',
      [0, 0, HEAVE],
      [0.42, 4.67],
      [0.6, 6.93],
      [0.78, 5.96],
      [1, 2 * Math.PI],
    ),
    hinge(
      'tub',
      [0, 0],
      [0.46, -0.12, HEAVE],
      [0.65, 0.09, SNAP],
      [0.8, -0.07],
      [1, 0],
    ),
    across('grin', [0, 0], [0.39, -16], [0.63, 13], [0.74, -14], [1, 0]),
    hinge('grin', [0, 0], [0.44, -0.19], [0.66, 0.18], [1, 0]),
    stretch(
      'grin',
      'scaleY',
      [0, 1],
      [0.39, 0.81],
      [0.61, 1.08],
      [0.79, 0.94],
      [1, 1],
    ),
    heave('blinders', [0, 0], [0.43, 1], [0.69, -11], [0.88, 13], [1, 0]),
    hinge('blinders', [0, 0], [0.6, -0.2], [0.78, 0.19], [1, 0]),
  ],
  charge: [
    hinge('drive', [0, 0], [0.3, -0.32, HEAVE], [1, 2.68]),
    hinge('caster', [0, 0], [0.3, -0.43, HEAVE], [1, 3.87]),
    hinge('crank', [0, 0], [0.3, -0.77], [1, 7.91]),
    hinge('tub', [0, 0], [0.26, -0.19], [0.32, -0.19], [0.73, 0.06], [1, 0.08]),
    hinge('grin', [0, 0], [0.27, 0.28], [0.61, -0.15], [1, 0.11]),
    across('blinders', [0, 0], [0.25, 8], [0.72, -15], [1, -8]),
    hinge('blinders', [0, 0], [0.25, 0.17], [0.58, -0.33], [1, -0.1]),
  ],
  struck: [
    hinge('tub', [0, 0, SNAP], [0.26, -0.16], [0.67, 0.05], [1, 0]),
    across('grin', [0, 0, SNAP], [0.25, -22], [0.67, 8], [1, 0]),
    stretch('grin', 'scaleX', [0, 1, SNAP], [0.2, 0.79], [0.58, 1.08], [1, 1]),
    heave(
      'blinders',
      [0, 0],
      [0.13, -14, HEAVE],
      [0.33, 69],
      [0.59, 63],
      [0.87, -8],
      [1, 0],
    ),
    hinge('blinders', [0, 0], [0.22, 0.12], [0.48, -0.23], [1, 0]),
    hinge('crank', [0, 0, SNAP], [0.29, -1.97], [0.62, 0.72], [1, 0]),
  ],
};
