import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { EARLY_SWEEP, HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const organist: PlayerPlan = {
  id: 'organist',
  facing: -1,
  contact: ['church', 20, 15],
  cycle: { period: 0.67 },
  joints: [
    ['church', 'root', 0, -5, 3, -92, 2],
    ['collar', 'church', 1, -26, 3, -67, 3, [202, 244], -0.21],
    ['left', 'church', 2, 13, 7, -31, 4, [160, 86]],
    ['right', 'church', 2, -7, 8, 31, 5, [160, 86]],
    ['choir', 'church', 3, 22, -26, -45, 3],
  ],
  run: [
    hinge(
      'church',
      [0, 0.04],
      [0.29, -0.04],
      [0.51, 0.02],
      [0.73, -0.05],
      [1, 0.04],
    ),
    heave('collar', [0, 2], [0.31, -6], [0.49, 3], [0.72, -4], [1, 2]),
    hinge('collar', [0, -0.11], [0.51, 0.15], [1, -0.11]),
    heave(
      'left',
      [0, 2],
      [0.19, -6, SNAP],
      [0.34, 1],
      [0.66, -3, HEAVE],
      [0.8, 2],
      [1, 2],
    ),
    heave(
      'right',
      [0, -6, SNAP],
      [0.19, 1],
      [0.38, -6, SNAP],
      [0.58, 2],
      [1, -6],
    ),
    hinge('choir', [0, 0.22], [0.35, -0.41], [0.71, 0.44], [1, 0.22]),
  ],
  near: [
    across('collar', [0, 2], [0.46, -5, HEAVE], [0.82, 9], [1, 6]),
    hinge('left', [0, 0], [0.53, 0.37], [1, -0.45]),
    hinge('right', [0, 0], [0.45, -0.32], [1, 0.37]),
    heave('choir', [0, 3], [0.48, -5], [1, -7]),
  ],
};

const quack: PlayerPlan = {
  id: 'quack',
  facing: -1,
  contact: ['bill', -17, -10],
  cycle: { period: 0.44 },
  joints: [
    ['rubber', 'root', 0, 3, 13, 82, 2],
    ['bill', 'rubber', 1, -15, -16, 62, 4, [173, 196]],
    ['halo', 'bill', 3, -2, -37, 52, 3],
    ['wing', 'rubber', 2, 9, 1, 63, 3, [57, 233]],
    ['far', 'rubber', 2, 0, -9, 57, 1, [57, 233], -0.51, 0xa8c4ffff],
  ],
  run: [
    heave('rubber', [0, -4], [0.29, 3], [0.73, -10], [1, -4]),
    hinge('bill', [0, -0.19], [0.47, 0.11], [0.63, 0.05], [1, -0.19]),
    hinge(
      'wing',
      [0, -0.25],
      [0.26, -0.52, EARLY_SWEEP],
      [0.54, 0.89],
      [0.69, 0.96],
      [1, -0.25],
    ),
    hinge(
      'far',
      [0, -0.42],
      [0.22, -0.37, EARLY_SWEEP],
      [0.49, 0.66],
      [0.75, 0.55],
      [1, -0.42],
    ),
    hinge('halo', [0, 0.18], [0.29, 0.56], [0.7, -0.06], [1, 0.18]),
    heave('halo', [0, 1], [0.29, -3], [0.7, 3], [1, 1]),
  ],
  near: [
    across('bill', [0, 2], [0.52, 4, SNAP], [0.81, -7, OVERSHOOT], [1, -4]),
    hinge('bill', [0, 0], [0.49, 0.31], [1, -0.17]),
    hinge('halo', [0, 0], [0.62, -0.23], [1, 0.59]),
  ],
};

const heartPilot: PlayerPlan = {
  id: 'heartpilot',
  facing: -1,
  contact: ['heart', -23, -2],
  cycle: { period: 0.37 },
  joints: [
    ['heart', 'root', 0, -2, -1, 81, 3],
    ['goggles', 'heart', 1, -4, -11, 67, 5],
    ['key', 'heart', 3, 25, 5, -44, 4, [225, 146], -0.13],
    ['port', 'heart', 2, -23, -5, -54, 1, [72, 226], 0.08],
    ['starboard', 'heart', 2, 22, -9, 57, 1, [72, 226], -0.14],
  ],
  run: [
    heave('heart', [0, -2], [0.33, 2], [0.82, -6], [1, -2]),
    hinge('heart', [0, 0.05], [0.58, -0.13], [1, 0.05]),
    hinge(
      'port',
      [0, 0.65],
      [0.17, 0.7, EARLY_SWEEP],
      [0.55, -0.92],
      [1, 0.65],
    ),
    hinge(
      'starboard',
      [0, -0.41],
      [0.15, -0.62, EARLY_SWEEP],
      [0.5, 1.16],
      [1, -0.41],
    ),
    hinge('key', [0, 0.26], [0.4, -0.52], [0.91, 0.31], [1, 0.26]),
    heave('goggles', [0, 2], [0.31, -5], [0.7, 3], [1, 2]),
  ],
  near: [
    across('goggles', [0, 2], [0.43, -4], [0.68, 1], [1, -8]),
    hinge('heart', [0, 0], [0.47, 0.34, HEAVE], [0.83, -0.24], [1, -0.18]),
    hinge('key', [0, 0], [0.4, -0.66], [1, 0.57]),
  ],
};

/** Fluttering fingers at the keyboard, a crooked halo and a clockwork heart in a nosedive. */
export const SERMON = { organist, quack, heartPilot };
