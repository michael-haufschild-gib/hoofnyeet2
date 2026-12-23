import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const breakfastPan: PlayerPlan = {
  id: 'breakfastpan',
  facing: -1,
  contact: ['skillet', -43, 2],
  cycle: { stride: 131 },
  joints: [
    ['skillet', 'root', 0, 2, 15, 106, 1],
    ['white', 'skillet', 1, -10, -4, 71, 3],
    ['yolk', 'white', 2, -2, -12, 57, 4],
    ['spatula', 'skillet', 3, 34, 7, 67, 2, [84, 240], -1.9],
  ],
  run: [
    springboard(15),
    hinge('skillet', [0, -0.07], [0.25, 0.18, SNAP], [0.51, -0.25], [1, -0.07]),
    heave(
      'white',
      [0, 0],
      [0.17, 2, [0.21, 0.52, 0.51, 1]],
      [0.55, -31, [0.49, 0, 0.78, 0.52]],
      [0.87, 2],
      [1, 0],
    ),
    hinge('white', [0, -0.11], [0.4, 0.29], [0.79, -0.15], [1, -0.11]),
    heave('yolk', [0, 5], [0.33, 1], [0.56, -8], [0.79, 4], [1, 5]),
    hinge('yolk', [0, 0.06], [0.27, -0.34], [0.76, 0.22], [1, 0.06]),
    // The blade slips out from under the white before the egg crests,
    // then gives under its weight on the catch.
    hinge(
      'spatula',
      [0, -0.21],
      [0.17, -0.29, [0.18, 0.29, 0.48, 1]],
      [0.37, 0.3],
      [0.57, 0.01, [0.5, 0, 0.8, 0.3]],
      [0.87, -0.28],
      [1, -0.21],
    ),
  ],
  near: [
    across('white', [0, 1], [0.57, 9], [1, -7]),
    hinge('yolk', [0, 0], [0.55, 0.37, SNAP], [1, -0.31]),
  ],
};

const gravy: PlayerPlan = {
  id: 'gravy',
  facing: -1,
  contact: ['nose', -29, -13],
  cycle: { stride: 87 },
  joints: [
    ['suit', 'root', 0, 9, 1, 70, 1],
    ['nose', 'suit', 1, -13, -21, 79, 4, [141, 156]],
    ['spill', 'suit', 2, -15, 11, 66, 5, [233, 153]],
    ['step', 'root', 3, -8, 18, 36, 3, [153, 52]],
    ['heel', 'root', 3, 14, 18, 36, 2, [153, 52], 0, FAR_LIMB],
  ],
  run: [
    ...tread('step', 'heel', -0.59, -4, 9, 5, 0),
    heave('suit', [0, -3], [0.21, 1], [0.46, -4], [0.73, 2], [1, -3]),
    hinge('suit', [0, -0.13], [0.56, 0.18], [1, -0.13]),
    hinge('nose', [0, 0.31], [0.38, -0.18], [0.81, 0.14], [1, 0.31]),
    across('nose', [0, -3], [0.47, 6], [1, -3]),
    hinge('spill', [0, 0.08], [0.31, -0.14], [0.74, 0.13], [1, 0.08]),
    heave('spill', [0, 4], [0.43, -7], [0.92, 5], [1, 4]),
  ],
  near: [
    hinge('spill', [0, 0], [0.58, 0.27, HEAVE], [0.87, -0.31], [1, -0.08]),
    hinge('nose', [0, 0], [0.57, -0.21, SNAP], [1, 0.28]),
    across('spill', [0, 0], [0.52, 7], [1, -8]),
  ],
};

const banquetFork: PlayerPlan = {
  id: 'banquetfork',
  facing: -1,
  contact: ['meat', -28, 0],
  cycle: { stride: 126 },
  joints: [
    ['fork', 'root', 0, 0, 38, 111, 1, [130, 253]],
    ['meat', 'fork', 3, -5, -53, 72, 2],
    ['panic', 'meat', 1, -1, -11, 37, 3],
    ['bacon', 'meat', 2, 13, 9, 55, 0, [48, 190], 0.32],
  ],
  run: [
    springboard(21),
    hinge('fork', [0, -0.08], [0.37, 0.29], [0.78, -0.17], [1, -0.08]),
    heave('meat', [0, 10], [0.17, 12, SNAP], [0.42, -5], [0.68, -8], [1, 10]),
    hinge('meat', [0, -0.21], [0.41, 0.26], [0.68, -0.31], [1, -0.21]),
    heave('panic', [0, 1], [0.36, -1], [0.79, 1.3], [1, 1]),
    hinge('bacon', [0, -0.01], [0.32, 0.79], [0.64, -0.21], [1, -0.01]),
  ],
  near: [
    heave('meat', [0, 0], [0.35, -5, OVERSHOOT], [1, 8]),
    hinge('bacon', [0, 0], [0.71, -0.63], [1, 0.24]),
    hinge('panic', [0, 0], [0.65, 0.18], [1, -0.14]),
  ],
};

/** The egg nearly clears the skillet. A waiter spills the gravy. A meatball rides a pogo fork. */
export const EGGED = { breakfastPan, gravy, banquetFork };
