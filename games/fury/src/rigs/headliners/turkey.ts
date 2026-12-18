import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge } from '../joints';
import type { HeadlinerPlan } from './joints';

/** Two drumsticks row the Last Turkey’s gravy boat. One serves as a catapult. */
export const ROAST: HeadlinerPlan = {
  id: 'last-turkey',
  front: -1,
  joints: [
    ['boat', 'root', 0, 0, -69, 235, 4],
    ['breast', 'boat', 1, 9, -40, 174, 2],
    ['neck', 'breast', 2, -27, -11, 115, 0, [118, 248], -0.43],
    ['squawk', 'neck', 3, 22, -51, 138, 5, [171, 239], 0.48],
    ['hat', 'squawk', 4, 4, -113, 113, 6, [132, 210], -0.12],
    ['port', 'breast', 5, -33, -2, -100, 1, [100, 188], -0.26],
    ['starboard', 'breast', 5, 6, 3, 122, 7, [104, 189], 0.04],
  ],
  feed: ['squawk', -67, -34],
  flank: ['boat', -106, -14],
  period: 1.13,
  wear: [
    hinge('hat', [0, -0.22], [0.4, -0.42], [1, -0.22]),
    hinge('starboard', [0, 0.25], [0.46, 0.64], [1, 0.25]),
    hinge('port', [0, -0.16], [0.71, 0.12], [1, -0.16]),
  ],
  idle: [
    hinge('boat', [0, 0.02], [0.41, -0.04], [1, 0.02]),
    hinge('neck', [0, -0.13], [0.31, 0.07], [0.72, -0.02], [1, -0.13]),
    hinge('squawk', [0, 0.08], [0.49, -0.07], [1, 0.08]),
    hinge('hat', [0, -0.11], [0.38, 0.07], [1, -0.11]),
    hinge('starboard', [0, 0.08], [0.57, -0.13], [1, 0.08]),
  ],
  pitch: [
    hinge(
      'neck',
      [0, 0],
      [0.41, 0.49, HEAVE],
      [0.64, -0.17],
      [0.75, 0.07],
      [1, 0],
    ),
    hinge('squawk', [0, 0], [0.36, -0.19], [0.67, 0.17], [1, 0]),
    hinge('port', [0, 0], [0.38, -0.92, HEAVE], [0.65, 0.91], [1, 0]),
    hinge('starboard', [0, 0], [0.46, 0.76], [0.71, -0.61], [1, 0]),
    hinge('boat', [0, 0], [0.48, 0.09], [0.7, -0.08], [1, 0]),
    heave('hat', [0, 0], [0.62, 0], [0.79, -19], [1, 0]),
  ],
  charge: [
    hinge(
      'boat',
      [0, 0],
      [0.25, 0.19],
      [0.32, 0.19],
      [0.56, -0.12],
      [1, -0.02],
    ),
    hinge('port', [0, 0], [0.25, 0.66], [0.7, -1.37], [1, -0.53]),
    hinge('starboard', [0, 0], [0.23, -0.46], [0.62, 1.59], [1, 0.27]),
    hinge('neck', [0, 0], [0.28, 0.33], [0.62, -0.51], [1, -0.35]),
    hinge('squawk', [0, 0], [0.48, 0.24], [1, 0.06]),
  ],
  struck: [
    hinge('neck', [0, 0, SNAP], [0.24, 0.44], [0.69, -0.14], [1, 0]),
    heave('neck', [0, 0], [0.42, 36], [0.76, -14], [1, 0]),
    hinge('starboard', [0, 0], [0.37, -1.41], [1, 0]),
    heave('hat', [0, 0, SNAP], [0.43, -58], [0.66, 3], [1, 0]),
    across('hat', [0, 0], [0.31, -51], [1, 0]),
    hinge('hat', [0, 0], [0.35, -0.87], [1, 0]),
  ],
};
