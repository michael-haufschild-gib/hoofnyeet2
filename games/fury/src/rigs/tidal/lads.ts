import { FAR_LIMB, tread } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const walrus: PlayerPlan = {
  id: 'walrus',
  facing: -1,
  cycle: { stride: 123 },
  contact: ['scuba', -29, 6],
  joints: [
    ['scuba', 'root', 0, 7, 8, 87, 1],
    ['mask', 'scuba', 1, -13, -13, 66, 3, [144, 227]],
    ['pipe', 'mask', 3, 13, -8, 47, 4, [89, 228], 0.15],
    ['stroke', 'scuba', 2, 1, 13, 45, 2, [246, 90]],
    ['rudder', 'scuba', 2, 25, 11, -43, 0, [232, 91], 0, FAR_LIMB],
  ],
  run: [
    heave(
      'scuba',
      [0, 1],
      [0.11, -2, SNAP],
      [0.5, -17, HEAVE],
      [0.9, 1],
      [1, 1],
    ),
    hinge('scuba', [0, 0], [0.31, 0.27], [0.7, -0.16], [1, 0]),
    hinge('mask', [0, -0.18], [0.2, 0.12], [0.54, -0.21], [1, -0.18]),
    hinge('stroke', [0, 0.01], [0.36, 0.62], [0.78, -0.14], [1, 0.01]),
    hinge('rudder', [0, -0.42], [0.47, 0.23], [0.71, -0.64], [1, -0.42]),
    hinge('pipe', [0, 0.23], [0.29, -0.13], [0.64, 0.16], [1, 0.23]),
  ],
  near: [
    across('mask', [0, 0], [0.32, 8, SNAP], [0.6, -5], [1, 1]),
    hinge('mask', [0, 0], [0.4, 0.33], [0.69, -0.14], [1, 0.06]),
    hinge('pipe', [0, 0], [0.29, 0.27], [0.57, -0.23], [1, 0.42]),
    hinge('stroke', [0, 0], [0.42, 0.43], [1, -0.04]),
  ],
};

const prawn: PlayerPlan = {
  id: 'prawn',
  facing: -1,
  cycle: { stride: 91 },
  contact: ['tail', -34, 8],
  joints: [
    ['tail', 'root', 0, 3, 4, 83, 1],
    ['hat', 'tail', 1, -17, -7, 68, 2, [152, 222]],
    ['draw', 'tail', 3, 1, 10, 56, 3, [249, 163]],
    ['spur', 'root', 2, -12, 21.5, 37, 0, [156, 64]],
    ['heel', 'root', 2, 10, 21.5, 37, -1, [156, 64], 0, FAR_LIMB],
  ],
  run: [
    ...tread('spur', 'heel', -0.45, -3, 9, 3, -2.5),
    heave('tail', [0, -2], [0.16, 2], [0.44, -2], [0.69, 3], [1, -2]),
    hinge('tail', [0, 0.16], [0.4, -0.13], [1, 0.16]),
    hinge(
      'hat',
      [0, -0.07],
      [0.27, 0.23],
      [0.55, -0.04],
      [0.74, 0.16],
      [1, -0.07],
    ),
    heave('hat', [0, 1], [0.31, -3], [0.71, 2], [1, 1]),
    hinge('draw', [0, -0.24], [0.44, -0.08], [0.71, -0.34], [1, -0.24]),
  ],
  near: [
    hinge(
      'draw',
      [0, 0],
      [0.34, -0.36, SNAP],
      [0.5, 0.14],
      [0.63, 0.31],
      [1, 0.09],
    ),
    across('draw', [0, 0], [0.27, 6], [0.48, -9, SNAP], [0.68, 3], [1, -8]),
    hinge('hat', [0, 0], [0.38, -0.27, OVERSHOOT], [0.68, 0.31], [1, -0.19]),
    hinge('tail', [0, 0], [0.42, -0.09], [0.64, 0.12], [1, -0.04]),
  ],
};

const cardShark: PlayerPlan = {
  id: 'cardshark',
  facing: -1,
  cycle: { stride: 96 },
  contact: ['dinner', -21, 4],
  joints: [
    ['dinner', 'root', 0, 3, 5, 68, 1],
    ['teeth', 'dinner', 1, -6, -15, 67, 2, [159, 219]],
    ['aces', 'dinner', 2, 16, -1, 48, 3, [225, 206]],
    ['shoe', 'root', 3, -10, 18, 38, 0, [183, 54]],
    ['toe', 'root', 3, 10, 18, 38, -1, [183, 54], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'toe', -0.45, -3, 8, 3, -4),
    heave('dinner', [0, -2], [0.17, 1], [0.49, -3], [0.73, 3], [1, -2]),
    hinge('dinner', [0, 0.09], [0.48, -0.11], [1, 0.09]),
    hinge('teeth', [0, -0.1], [0.27, 0.17], [0.58, -0.14], [1, -0.1]),
    hinge('aces', [0, 0.38], [0.38, 0.11], [0.77, 0.51], [1, 0.38]),
    heave('aces', [0, 4], [0.31, -1], [0.69, 6], [1, 4]),
  ],
  near: [
    across('aces', [0, 0], [0.34, -16, HEAVE], [0.66, -6], [1, -11]),
    hinge('aces', [0, 0], [0.39, -0.5, SNAP], [0.64, -1.5], [1, -1.06]),
    heave('aces', [0, 0], [0.32, -7], [0.79, 6], [1, 0]),
    across('teeth', [0, 0], [0.39, 7], [0.62, -6], [1, -3]),
    hinge('teeth', [0, 0], [0.43, -0.29], [0.61, 0.21], [1, -0.13]),
  ],
};

/** A frantic dog paddle, a quick draw and a shark peeking over four aces. */
export const LADS = { walrus, prawn, cardShark };
