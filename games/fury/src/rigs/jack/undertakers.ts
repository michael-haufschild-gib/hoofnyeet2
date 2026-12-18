import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB } from '../players/steps';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { COIL_SEAT, coilStride } from './coil';

const graveMole: PlayerPlan = {
  id: 'gravemole',
  facing: -1,
  cycle: { stride: 119 },
  contact: ['snout', -15, -13],
  muzzle: ['snout', 6, -53],
  joints: [
    ...COIL_SEAT,
    ['collar', 'seat', 2, 0, -9, 48, 2, [144, 159], 2.95],
    ['snout', 'seat', 1, -5, -30, 64, 3, [138, 173]],
    ['spade', 'seat', 3, 19, -25, 58, 4, [209, 82]],
  ],
  run: [
    ...coilStride(11, 15, 0.12),
    hinge('snout', [0, -0.25], [0.32, 0.19], [0.72, -0.16], [1, -0.25]),
    heave('snout', [0, 2], [0.35, 4], [0.58, -4], [1, 2]),
    hinge('collar', [0, 0.11], [0.54, -0.22], [1, 0.11]),
    hinge(
      'spade',
      [0, -0.16],
      [0.21, 0.14],
      [0.6, -0.65, HEAVE],
      [0.9, 0.26],
      [1, -0.16],
    ),
    across('spade', [0, 3], [0.49, 7], [0.78, -4], [1, 3]),
  ],
  near: [
    hinge('snout', [0, 0], [0.38, 0.13], [0.7, -0.18], [1, 0.11]),
    hinge('spade', [0, 0], [0.57, -0.19, SNAP], [0.77, 0.37], [1, 0.18]),
    heave('spade', [0, 0], [0.61, -15, HEAVE], [1, 1]),
  ],
};

const snorkelBones: PlayerPlan = {
  id: 'snorkelbones',
  facing: -1,
  cycle: { stride: 128 },
  contact: ['skull', -14, 3],
  crown: ['skull', -1, -41],
  muzzle: ['ribs', -1, 9],
  joints: [
    ...COIL_SEAT,
    ['ribs', 'seat', 1, 1, -26, 57, 2],
    ['skull', 'ribs', 2, -3, -14, 56, 4, [138, 231]],
    ['wave', 'ribs', 3, 17, -3, -53, 3, [151, 252], 0.48],
    ['flail', 'ribs', 3, -14, -1, 53, 1, [151, 252], -0.61, FAR_LIMB],
  ],
  run: [
    ...coilStride(13, 11, -0.13),
    hinge('ribs', [0, -0.08], [0.42, 0.18], [0.65, -0.15], [1, -0.08]),
    hinge('skull', [0, -0.12], [0.31, 0.23], [0.7, -0.29], [1, -0.12]),
    heave('skull', [0, 5], [0.47, -3], [0.82, 4], [1, 5]),
    hinge(
      'wave',
      [0, 0.58],
      [0.28, -0.38],
      [0.61, 0.81],
      [0.82, -0.22],
      [1, 0.58],
    ),
    hinge(
      'flail',
      [0, 0.21],
      [0.24, -0.74],
      [0.57, 0.16],
      [0.83, -0.45],
      [1, 0.21],
    ),
  ],
  near: [
    across('skull', [0, 1], [0.46, 7, OVERSHOOT], [1, -6]),
    hinge('wave', [0, 0], [0.34, -0.23], [1, 0.47]),
    hinge('flail', [0, 0], [0.56, 0.31], [1, -0.26]),
    heave('ribs', [0, 0], [0.47, 3], [1, -4]),
  ],
};

const wakeUp: PlayerPlan = {
  id: 'wakeup',
  facing: -1,
  cycle: { stride: 96 },
  contact: ['clock', -24, -1],
  muzzle: ['clock', 0, -47],
  joints: [
    ...COIL_SEAT,
    ['clock', 'seat', 1, 0, -30, 68, 4],
    ['hammer', 'clock', 2, -2, -17, 37, 2, [132, 241]],
    ['wave', 'clock', 3, -18, 5, 47, 3, [245, 211]],
    ['snooze', 'clock', 3, 18, 1, -51, 1, [245, 211], 0, FAR_LIMB],
  ],
  run: [
    ...coilStride(7, 16, 0.14),
    hinge(
      'clock',
      [0, -0.16],
      [0.29, 0.14],
      [0.6, -0.18],
      [0.78, 0.13],
      [1, -0.16],
    ),
    hinge(
      'hammer',
      [0, -0.6],
      [0.19, 0.61],
      [0.4, -0.49],
      [0.71, 0.53],
      [1, -0.6],
    ),
    hinge('wave', [0, -0.96], [0.44, 0.49], [0.65, -0.31], [1, -0.96]),
    hinge('snooze', [0, -0.21], [0.32, 0.8], [0.66, -0.66], [1, -0.21]),
  ],
  near: [
    heave('clock', [0, 0], [0.45, 5, SNAP], [0.81, -6], [1, 2]),
    hinge('wave', [0, 0], [0.47, -0.28], [1, 0.54]),
    hinge('snooze', [0, 0], [0.62, 0.3], [1, -0.43]),
  ],
};

/** A spade swings past the buck teeth, a skeleton begs for rescue and the alarm tries to hit snooze. */
export const UNDERTAKERS = { graveMole, snorkelBones, wakeUp };
