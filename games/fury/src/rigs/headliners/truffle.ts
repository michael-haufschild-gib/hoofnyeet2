import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge, reveal } from '../joints';
import type { HeadlinerPlan } from './joints';

/** A truffle up the snout makes Trufflosaurus Rex sneeze fossils. */
export const TUSKS: HeadlinerPlan = {
  id: 'truffle',
  front: -1,
  joints: [
    ['tail', 'root', 0, 21, -127, 227, 1],
    ['far', 'tail', 3, -39, 38, 115, 0, [176, 79], 0.14],
    ['thigh', 'tail', 3, 24, 30, 129, 2, [157, 78], -0.13],
    ['snout', 'tail', [1, 2], -24, -49, 170, 4, [182, 158]],
    ['claw', 'tail', 4, -10, -3, 77, 6, [215, 171], -0.51],
    ['spore', 'snout', [null, 5], -91, 19, 67, 5],
  ],
  feed: ['snout', -98, 42],
  flank: ['tail', -93, 26],
  period: 0.71,
  wear: [
    hinge('claw', [0, 0.38], [0.56, -0.36], [1, 0.38]),
    heave('snout', [0, 3], [0.47, 9], [1, 3]),
    hinge('thigh', [0, -0.12], [0.21, 0.05], [0.59, -0.19], [1, -0.12]),
  ],
  idle: [
    heave('tail', [0, -2], [0.48, 1], [1, -2]),
    hinge('snout', [0, -0.06], [0.61, 0.08], [1, -0.06]),
    hinge('claw', [0, -0.11], [0.33, 0.18], [0.67, 0.03], [1, -0.11]),
    hinge('far', [0, -0.13], [0.55, 0.12], [1, -0.13]),
    hinge('thigh', [0, 0.06], [0.55, -0.08], [1, 0.06]),
  ],
  pitch: [
    reveal('snout', [0, 1], [0.21, 2], [0.61, 1]),
    hinge(
      'snout',
      [0, 0],
      [0.51, 0.38, HEAVE],
      [0.66, -0.26, SNAP],
      [0.8, 0.06],
      [1, 0],
    ),
    across('snout', [0, 0], [0.49, 18], [0.66, -12], [1, 0]),
    hinge('claw', [0, 0], [0.33, 0.36], [0.54, -0.6], [0.73, 0.7], [1, 0]),
    hinge('tail', [0, 0], [0.51, 0.11], [0.7, -0.12], [1, 0]),
  ],
  charge: [
    hinge(
      'tail',
      [0, 0],
      [0.23, 0.14],
      [0.32, 0.14],
      [0.61, -0.23],
      [1, -0.09],
    ),
    hinge('snout', [0, 0], [0.3, 0.39], [0.57, -0.23], [1, -0.07]),
    hinge('far', [0, 0], [0.29, -0.61], [0.59, 0.79], [1, -0.16]),
    hinge('thigh', [0, 0], [0.31, 0.88], [0.68, -0.57], [1, 0.2]),
    heave('thigh', [0, 0], [0.29, -11], [0.6, -1], [1, 0]),
    hinge('claw', [0, 0], [0.3, 0.83], [0.62, -0.13], [1, 0.31]),
  ],
  struck: [
    reveal('snout', [0, 2], [0.49, 1]),
    reveal('spore', [0, null], [0.07, 5], [0.79, null]),
    hinge('snout', [0, 0, SNAP], [0.27, 0.47], [0.63, -0.27], [1, 0]),
    hinge('claw', [0, 0], [0.36, 0.96], [0.68, -0.4], [1, 0]),
    heave('spore', [0, 0], [0.49, -22], [1, 0]),
    hinge('spore', [0, 0], [0.42, -0.45], [1, 0]),
  ],
};
