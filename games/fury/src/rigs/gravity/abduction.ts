import { FAR_LIMB } from '../players/steps';
import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const bloomers: PlayerPlan = {
  id: 'bloomers',
  facing: -1,
  cycle: { period: 0.64 },
  contact: ['pants', -32, 2],
  joints: [
    ['pants', 'root', 0, 0, -13, 83, 2],
    ['bow', 'pants', 1, -10, -19, 45, 4, [141, 103]],
    ['sole', 'pants', 2, -17, 18, 46, 3, [149, 83]],
    ['heel', 'pants', 2, 18, 17, 45, 1, [149, 83], 0, FAR_LIMB],
    ['wave', 'pants', 3, 18, -16, 54, 0, [142, 220]],
  ],
  run: [
    heave('pants', [0, -12], [0.42, 2], [0.76, -15], [1, -12]),
    hinge('pants', [0, -0.14], [0.48, 0.23], [1, -0.14]),
    hinge('bow', [0, 0.3], [0.56, -0.39], [1, 0.3]),
    hinge('sole', [0, -0.43], [0.53, 0.37], [1, -0.43]),
    hinge('heel', [0, 0.46], [0.54, -0.59], [1, 0.46]),
    heave('sole', [0, 1], [0.42, -8], [0.7, 5], [1, 1]),
    heave('heel', [0, -8], [0.47, 2], [0.79, -11], [1, -8]),
    hinge(
      'wave',
      [0, 0.21],
      [0.23, -0.62],
      [0.53, 0.71],
      [0.78, -0.36],
      [1, 0.21],
    ),
  ],
  near: [
    heave('wave', [0, 29], [0.45, 9, SNAP], [0.69, -4], [1, 1]),
    heave('heel', [0, 0], [0.47, -9], [1, 3]),
    hinge('wave', [0, 0], [0.59, 0.44], [1, -0.36]),
    hinge('sole', [0, 0], [0.55, 0.1, OVERSHOOT], [1, 0.55]),
  ],
};

const glitterBall: PlayerPlan = {
  id: 'glitterball',
  facing: -1,
  contact: ['root', -33, 6],
  cycle: { stride: 245 },
  joints: [
    ['disco', 'root', 0, 0, 1, 98, 1, [144, 162]],
    ['shades', 'root', 1, -7, -6, 78, 3],
    ['grin', 'root', 2, -9, 14, 43, 2],
    ['bling', 'root', 3, 29, -3, 38, 4, [144, 38]],
  ],
  run: [
    heave(
      'root',
      [0, 6],
      [0.375, 6],
      [0.427, -2],
      [0.5, -6],
      [0.565, -2],
      [0.635, 6],
      [1, 6],
    ),
    hinge('disco', [0, 0, 'linear'], [1, -2 * Math.PI]),
    hinge('shades', [0, -0.08], [0.24, 0.16], [0.66, -0.18], [1, -0.08]),
    heave('shades', [0, 3], [0.39, -5], [0.73, 4], [1, 3]),
    across('grin', [0, -4], [0.51, 7], [1, -4]),
    hinge('grin', [0, -0.18], [0.4, 0.24], [0.73, 0.03], [1, -0.18]),
    hinge('bling', [0, 0.29], [0.3, -1.1], [0.69, -0.12], [1, 0.29]),
  ],
  near: [
    heave('shades', [0, 0], [0.46, -9], [0.74, 4], [1, 8]),
    hinge('shades', [0, 0], [0.54, 0.32], [1, -0.12]),
    heave('grin', [0, 0], [0.48, -5], [1, 6]),
    hinge('bling', [0, 0], [1, -0.47]),
  ],
};

const ufo: PlayerPlan = {
  id: 'ufo',
  facing: -1,
  contact: ['dish', -40, -4],
  muzzle: ['pincer', -50, 21],
  cycle: { period: 0.81 },
  joints: [
    ['dish', 'root', 0, 0, 4, 101, 2],
    ['dome', 'dish', 1, 5, -13, 77, 3, [140, 236]],
    ['pincer', 'dish', 2, -17, -2, 56, 4, [249, 78], -0.27],
    ['flare', 'dish', 3, 11, 13, 39, 1, [142, 46]],
    ['pilot', 'dish', 3, 24, 11, 27, 0, [142, 46]],
  ],
  run: [
    heave('dish', [0, -15], [0.37, -24], [0.75, -15], [1, -15]),
    hinge('dish', [0, -0.07], [0.39, 0.13], [0.82, -0.14], [1, -0.07]),
    hinge('dome', [0, 0.12], [0.51, -0.1], [1, 0.12]),
    hinge('pincer', [0, 0.16], [0.58, -0.15], [1, 0.16]),
    hinge('flare', [0, 0.25], [0.43, -0.14], [1, 0.25]),
    heave('flare', [0, -8], [0.33, 0], [0.58, -12], [0.82, 1], [1, -8]),
    heave('pilot', [0, 1], [0.31, -8], [0.63, 1], [0.88, -6], [1, 1]),
  ],
  near: [
    hinge('pincer', [0, 0], [0.46, 0.53], [0.78, -0.2], [1, 0.37]),
    hinge('dome', [0, 0], [0.47, 0.15], [1, -0.26]),
  ],
  reaction: [
    across('pincer', [0, 0], [0.34, 16], [0.66, -3], [1, -15]),
    heave('pincer', [0, 0], [0.42, -4], [0.72, -3], [1, -9]),
    hinge('pincer', [0, 0], [0.31, -0.12, HEAVE], [0.69, 0.27], [1, 0.49]),
    hinge('dome', [0, 0], [0.7, -0.22], [1, 0.34]),
    hinge('dish', [0, 0], [0.35, -0.08], [0.74, 0.04, SNAP], [1, 0.19]),
    heave('dish', [0, 0], [0.38, -5], [0.75, -3, SNAP], [1, 4]),
  ],
};

/** A haunted pair of bloomers, a disco diva and a grave-robbing claw machine. */
export const ABDUCTION = { bloomers, glitterBall, ufo };
