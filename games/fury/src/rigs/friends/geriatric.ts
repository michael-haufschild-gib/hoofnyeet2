import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const grannyLeg: PlayerPlan = {
  id: 'grannyleg',
  facing: -1,
  cycle: { stride: 83 },
  contact: ['curlers', -21, 13],
  joints: [
    ['curlers', 'root', 0, 0, -11, 82, 2],
    ['teeth', 'curlers', 3, -3, 8, 53, 3, [148, 150], -0.06],
    ['needle', 'curlers', 1, 21, 17, 63, 4, [206, 219], 0.18],
    ['shoe', 'root', 2, -7, 15, 41, 1, [183, 51]],
    ['boot', 'root', 2, 12, 15, 41, 0, [183, 51], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.32, -3, 9, 4, -4),
    hinge('curlers', [0, 0.11], [0.49, -0.16], [1, 0.11]),
    heave('curlers', [0, -2], [0.19, 3], [0.48, -1], [0.67, 2], [1, -2]),
    hinge('teeth', [0, 0.11], [0.32, -0.27], [0.71, 0.17], [1, 0.11]),
    heave('teeth', [0, 0], [0.26, -4], [0.47, 4], [0.79, -2], [1, 0]),
    hinge('needle', [0, 0.43], [0.56, -0.09], [1, 0.43]),
  ],
  near: [
    hinge(
      'needle',
      [0, 0.16],
      [0.34, 0.61, HEAVE],
      [0.56, -1.22],
      [0.71, -1.13, SNAP],
      [1, 0.13],
    ),
    across('needle', [0, 0], [0.33, 3], [0.6, -13], [1, 2]),
    hinge('teeth', [0, 0], [0.48, 0.21], [0.78, -0.29], [1, -0.18]),
    across('teeth', [0, 0], [0.45, 3], [0.78, -6], [1, -5]),
  ],
};

const nursePin: PlayerPlan = {
  id: 'nursepin',
  facing: -1,
  cycle: { stride: 105 },
  contact: ['pin', -14, 11],
  joints: [
    ['pin', 'root', 0, -4, -10, 87, 2],
    ['jaw', 'pin', 3, -4, 3, 62, 3],
    ['forceps', 'pin', 1, 5, 19, 60, 4, [241, 129], -0.23],
    ['shoe', 'root', 2, -6, 13, 42, 1, [210, 43]],
    ['boot', 'root', 2, 6, 13, 42, 0, [210, 43], 0, FAR_LIMB],
  ],
  run: [
    ...tread('shoe', 'boot', -0.45, -3, 10, 4, -3),
    hinge('pin', [0, -0.1], [0.51, 0.16], [1, -0.1]),
    heave('pin', [0, -3], [0.18, 1], [0.47, -2], [0.69, 2], [1, -3]),
    hinge('jaw', [0, 0.17], [0.54, -0.14], [1, 0.17]),
    hinge('forceps', [0, 0.23], [0.31, -0.31], [0.69, 0.28], [1, 0.23]),
    heave('forceps', [0, 1], [0.42, -5], [0.8, 3], [1, 1]),
  ],
  near: [
    across(
      'forceps',
      [0, 0],
      [0.32, 11, HEAVE],
      [0.52, -9],
      [0.71, 8, SNAP],
      [1, -8],
    ),
    hinge('forceps', [0, 0], [0.43, -0.36], [0.61, 0.62], [1, 0.32]),
    across('jaw', [0, 1], [0.4, 6], [0.62, -4], [1, -2]),
    hinge('pin', [0, 0], [0.32, 0.19], [0.64, -0.14], [1, -0.07]),
  ],
};

const babyPin: PlayerPlan = {
  id: 'babypin',
  facing: -1,
  cycle: { period: 0.38 },
  contact: ['fist', -29, -8],
  joints: [
    ['pin', 'root', 0, -4, -10, 84, 2],
    ['face', 'pin', 3, -1, 4, 58, 4],
    ['fist', 'pin', 1, 2, 19, 56, 3, [226, 180], -0.17],
    ['arm', 'pin', 1, 11, 16, -50, 0, [226, 180], 0.16, FAR_LIMB],
    ['sock', 'root', 2, -8, 16, 39, 1, [121, 57]],
    ['kick', 'root', 2, 6, 16, 39, 0, [121, 57], 0, FAR_LIMB],
  ],
  run: [
    springboard(18),
    hinge('pin', [0, 0.06], [0.43, -0.24], [0.73, 0.21], [1, 0.06]),
    hinge('face', [0, 0.18], [0.46, -0.11], [1, 0.18]),
    heave('face', [0, 1], [0.31, -6], [0.78, 4], [1, 1]),
    hinge('fist', [0, -0.19], [0.47, 0.44], [0.8, -0.39], [1, -0.19]),
    hinge('arm', [0, 0.53], [0.54, -0.66], [1, 0.53]),
    hinge('sock', [0, 0.03], [0.41, 1.05], [0.89, -0.17], [1, 0.03]),
    hinge('kick', [0, -0.09], [0.39, -1.31], [0.77, 0.12], [1, -0.09]),
  ],
  near: [
    across(
      'fist',
      [0, 2],
      [0.24, 10, HEAVE],
      [0.49, -8],
      [0.74, 8, SNAP],
      [1, -8],
    ),
    hinge('fist', [0, 0], [0.33, -0.21], [0.56, 0.41], [1, -0.13]),
    hinge('arm', [0, 0], [0.46, -0.51, OVERSHOOT], [0.8, 0.28], [1, 0.12]),
    across('face', [0, 0], [0.37, 4], [0.73, -6], [1, -3]),
  ],
};

/** A knitting needle, the long arm of the maternity ward and a right hook in woolly socks. */
export const GERIATRIC = { grannyLeg, nursePin, babyPin };
