import { across, heave, hinge, reveal } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';
import { FAR_LIMB, tread } from '../players/steps';

const stork: PlayerPlan = {
  id: 'stork',
  facing: 1,
  cycle: { period: 0.51 },
  contact: ['parcel', 8, 24],
  joints: [
    ['bag', 'root', 0, -18, -4, 64, 1],
    ['courier', 'bag', 1, 15, -9, 70, 3, [33, 224]],
    ['parcel', 'courier', 3, 45, -16, 44, 2, [151, 42]],
    ['wing', 'bag', 2, -4, -12, 57, 4, [212, 238]],
    ['feathers', 'bag', 2, 13, -11, 56, 0, [212, 238], 0, FAR_LIMB],
  ],
  run: [
    hinge(
      'wing',
      [0, 0.19, LATE_SWEEP],
      [0.39, -1.21],
      [0.72, 0.42],
      [1, 0.19],
    ),
    hinge(
      'feathers',
      [0, 0.64, LATE_SWEEP],
      [0.47, -0.33],
      [0.83, 0.78],
      [1, 0.64],
    ),
    heave('bag', [0, 3], [0.19, 6, SNAP], [0.59, -10], [1, 3]),
    hinge('courier', [0, 0.11], [0.43, -0.07], [0.79, 0.04], [1, 0.11]),
    hinge('parcel', [0, 0.15], [0.38, 0.42], [0.88, 0.01], [1, 0.15]),
  ],
  near: [
    hinge('courier', [0, 0], [0.46, 0.16], [0.81, -0.17], [1, 0.03]),
    hinge('parcel', [0, 0], [0.4, 0.08], [0.81, -0.48], [1, -0.31]),
    heave('bag', [0, -12], [0.52, -4], [1, 6]),
  ],
};

const ghost: PlayerPlan = {
  id: 'ghost',
  facing: 1,
  cycle: { period: 0.86 },
  contact: ['sheet', 27, 14],
  joints: [
    ['sheet', 'root', 0, -8, -2, 72, 0, [144, 109], 0.22],
    ['haunt', 'sheet', [1, 3], 13, -11, 65, 1, [112, 224]],
    ['halo', 'haunt', 2, 5, -47, 34, 2, [141, 186]],
  ],
  run: [
    heave('sheet', [0, -4], [0.39, -17], [0.86, -1], [1, -4]),
    hinge('sheet', [0, -0.1], [0.47, 0.19], [1, -0.1]),
    hinge('haunt', [0, 0.07], [0.34, -0.17], [0.72, 0.02], [1, 0.07]),
    hinge('halo', [0, -0.26], [0.38, 0.32], [0.71, 0.09], [1, -0.26]),
    heave('halo', [0, -4], [0.37, -10], [0.76, -1], [1, -4]),
    across('halo', [0, 6], [0.57, -3], [1, 6]),
  ],
  near: [
    reveal('haunt', [0, 1], [0.58, 3]),
    hinge('sheet', [0, 0], [0.47, 0.01, OVERSHOOT], [0.75, -0.38], [1, -0.15]),
    heave('halo', [0, 1], [0.56, 2, SNAP], [0.78, -14], [1, -6]),
    hinge('halo', [0, 0], [0.56, 0, 'linear'], [1, Math.PI * 2]),
  ],
};

const skeleton: PlayerPlan = {
  id: 'skeleton',
  facing: 1,
  cycle: { stride: 111 },
  contact: ['cage', 29, 4],
  joints: [
    ['cage', 'root', 0, -6, -5, 72, 2],
    ['skull', 'cage', 1, 21, 0, 61, 3, [98, 254]],
    ['tail', 'cage', 3, -29, -8, 46, 1, [210, 48]],
    ['knee', 'root', 2, -30, -10, 68, 1, [143, 38]],
    ['hock', 'root', 2, -26, -10, 68, 0, [143, 38], 0, FAR_LIMB],
    ['toe', 'root', 2, 9, 6, 49, 1, [143, 38]],
    ['sole', 'root', 2, 15, 6, 49, 0, [143, 38], 0, FAR_LIMB],
  ],
  run: [
    ...tread('knee', 'hock', 0.4, 1, 12, 3, 4),
    ...tread('sole', 'toe', 0.55, 3, 9, 3, 3),
    heave('cage', [0, -1], [0.18, 2], [0.41, -2], [0.69, 2], [1, -1]),
    hinge('cage', [0, 0.11], [0.45, -0.09], [1, 0.11]),
    hinge('tail', [0, 0.23], [0.57, 0.89], [1, 0.23]),
    hinge('skull', [0, -0.16], [0.32, 0.15], [0.65, -0.05], [1, -0.16]),
  ],
  near: [
    hinge('skull', [0, 0], [0.35, -0.24, OVERSHOOT], [0.64, 0.55], [1, 0.43]),
    across('skull', [0, -4], [0.58, -3], [1, -1]),
    hinge('tail', [0, 0], [0.5, 0.06], [1, 0.56]),
  ],
};

/** The stork's swinging package, a familiar face in a sheet and a rattling charge. */
export const NIGHTSHIFT = { stork, ghost, skeleton };
