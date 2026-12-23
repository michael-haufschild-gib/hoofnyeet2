import { FAR_LIMB, springboard } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { EARLY_SWEEP, HEAVE, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const brainJar: PlayerPlan = {
  id: 'brainjar',
  facing: -1,
  cycle: { stride: 137 },
  contact: ['tank', -27, 11],
  joints: [
    ['tank', 'root', 0, 0, 5, 88, 1],
    ['mind', 'tank', 1, 0, 4, 47, 2],
    ['air', 'tank', 2, 20, 3, 17, 3],
    ['gas', 'tank', 2, -20, 5, -12, 3],
    ['aerial', 'tank', 3, 0, -33, 37, 0, [148, 237]],
  ],
  run: [
    springboard(16),
    hinge('tank', [0, 0], [0.33, -0.23], [0.72, 0.19], [1, 0]),
    across('mind', [0, 4], [0.39, -5], [0.8, 5], [1, 4]),
    heave('mind', [0, 3], [0.34, 6], [0.71, -3], [1, 3]),
    hinge('mind', [0, -0.06], [0.48, 0.22], [0.82, -0.13], [1, -0.06]),
    heave('air', [0, 13], [0.67, -14], [1, 13]),
    heave('gas', [0, -13], [0.3, 13], [0.75, -9], [1, -13]),
    hinge(
      'aerial',
      [0, 0.31],
      [0.25, -0.56],
      [0.52, 0.26],
      [0.81, -0.13],
      [1, 0.31],
    ),
  ],
  near: [
    across('mind', [0, 0], [0.53, 3, HEAVE], [0.77, -6], [1, -4]),
    hinge('mind', [0, 0], [0.56, 0.14, SNAP], [1, -0.22]),
    hinge('aerial', [0, 0], [0.54, 0.31], [0.71, -0.58], [1, 0.12]),
  ],
};

const beef: PlayerPlan = {
  id: 'beef',
  facing: -1,
  cycle: { period: 0.46 },
  contact: ['meat', -39, 16],
  joints: [
    ['meat', 'root', 0, 0, -13, 99, 2],
    ['feather', 'meat', 1, 24, 6, 60, 3, [50, 234]],
    ['plume', 'meat', 1, 3, -5, 65, 0, [50, 234], -0.61, FAR_LIMB],
    ['halo', 'meat', 2, -9, -29, 62, 4],
    ['tail', 'meat', 3, 29, -3, 54, 1, [48, 154]],
  ],
  run: [
    heave('meat', [0, 1], [0.49, -10], [0.83, 5], [1, 1]),
    hinge('meat', [0, -0.08], [0.57, 0.17], [1, -0.08]),
    hinge(
      'feather',
      [0, -0.44, LATE_SWEEP],
      [0.43, 1.41],
      [0.65, 0.93, EARLY_SWEEP],
      [1, -0.44],
    ),
    hinge('plume', [0, -0.64], [0.34, 1.46], [0.87, -0.73], [1, -0.64]),
    hinge('halo', [0, 0.48], [0.64, -0.23], [1, 0.48]),
    heave('halo', [0, -3], [0.46, 4], [0.77, -3], [1, -3]),
    hinge('tail', [0, 0.28], [0.54, -0.63], [1, 0.28]),
  ],
  near: [
    hinge('meat', [0, 0], [0.68, 0.13], [1, -0.37]),
    across('halo', [0, 0], [0.52, 5, OVERSHOOT], [1, -18]),
    heave('halo', [0, 0], [0.67, 4], [1, 22]),
    hinge('halo', [0, 0], [0.55, -0.37], [1, -0.98]),
    hinge('tail', [0, 0], [1, 0.59]),
  ],
};

const vacant: PlayerPlan = {
  id: 'vacant',
  facing: -1,
  cycle: { period: 0.77 },
  contact: ['saucer', -45, -2],
  joints: [
    ['saucer', 'root', 0, 0, 7, 112, 5],
    ['cabin', 'saucer', 1, 0, -34, 89, 1],
    ['seat', 'saucer', 2, -1, -17, 47, 2, [136, 220]],
    ['glass', 'cabin', 1, 0, 0, 89, 3, [144, 144], 0, 0xffffff4a],
    ['exhaust', 'saucer', 3, 0, 10, 46, 0, [144, 53]],
  ],
  run: [
    heave('saucer', [0, -22], [0.32, -9], [0.65, -25], [1, -22]),
    hinge('saucer', [0, -0.09], [0.36, 0.18], [0.72, -0.36], [1, -0.09]),
    hinge('seat', [0, 0.19], [0.42, -0.37], [0.79, 0.42], [1, 0.19]),
    across('seat', [0, -1], [0.4, -8], [0.76, 7], [1, -1]),
    heave('seat', [0, -4], [0.3, 2], [0.6, -7], [1, -4]),
    hinge('exhaust', [0, -0.21], [0.27, 0.18], [0.64, -0.47], [1, -0.21]),
    heave('exhaust', [0, 0], [0.39, -8], [0.61, 1], [0.86, -11], [1, 0]),
  ],
  near: [
    hinge('cabin', [0, 0], [0.54, 0.05], [1, -0.23]),
    across('cabin', [0, 0], [0.69, 2], [1, -4]),
    hinge('seat', [0, 0], [0.5, 0.14, SNAP], [0.81, -0.68], [1, -0.52]),
    across('seat', [0, 0], [0.72, -8], [1, -11]),
  ],
};

/** A brain sloshes in brine. A steak loses its halo. A chair takes the controls. */
export const TENDER = { brainJar, beef, vacant };
