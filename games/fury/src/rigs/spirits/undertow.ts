import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { springboard } from '../players/steps';

const hauntedVac: PlayerPlan = {
  id: 'hauntedvac',
  facing: -1,
  contact: ['nozzle', -5, 12],
  cycle: { period: 0.78 },
  joints: [
    ['vacuum', 'root', 0, 17, 14, 82, 2],
    ['hose', 'vacuum', 1, -28, 15, -54, 3, [236, 67], Math.PI],
    ['nozzle', 'hose', 2, -35, 26, 45, 4, [172, 86]],
    ['ghost', 'nozzle', 3, -8, 13, -52, 5, [112, 205], Math.PI],
  ],
  run: [
    hinge('vacuum', [0, 0.03], [0.32, -0.05], [0.72, 0.04], [1, 0.03]),
    heave('vacuum', [0, 0], [0.23, -2], [0.54, 1], [0.74, -2], [1, 0]),
    hinge('hose', [0, 0.1], [0.38, -0.36], [0.81, 0.18], [1, 0.1]),
    hinge('nozzle', [0, -0.11], [0.47, -0.21], [0.83, 0.13], [1, -0.11]),
    hinge('ghost', [0, 0.45], [0.32, -0.24], [0.67, 0.29], [1, 0.45]),
    heave('ghost', [0, 4], [0.37, -5, HEAVE], [0.64, 4], [1, 4]),
  ],
  near: [
    hinge('hose', [0, 0], [0.43, 0.04], [0.82, -0.19], [1, -0.07]),
    hinge('ghost', [0, 0], [0.51, 0.47, HEAVE], [0.84, -0.35], [1, -0.2]),
    heave('ghost', [0, 1], [0.59, 3, OVERSHOOT], [1, -9]),
  ],
};

const deskBell: PlayerPlan = {
  id: 'deskbell',
  facing: -1,
  contact: ['ring', -28, 5],
  cycle: { period: 0.56 },
  joints: [
    ['stand', 'root', 3, 0, 22, 96, 1],
    ['ring', 'root', 0, 0, 8, 92, 2],
    ['button', 'ring', 1, 0, -26, 33, 1, [142, 217]],
    ['press', 'button', 2, -2, -19, 52, 4, [104, 248], 0.37],
  ],
  run: [
    hinge('stand', [0, 0], [0.61, 0], [0.79, -0.08], [0.93, 0.05], [1, 0]),
    hinge(
      'ring',
      [0, 0.06],
      [0.49, 0],
      [0.67, 0.02, SNAP],
      [0.76, -0.12],
      [0.87, 0.08],
      [1, 0.06],
    ),
    heave(
      'button',
      [0, 6],
      [0.43, -4, HEAVE],
      [0.69, 10, SNAP],
      [0.84, 3],
      [1, 6],
    ),
    hinge('press', [0, -0.31], [0.44, 0.32, HEAVE], [0.69, -0.53], [1, -0.31]),
  ],
  near: [
    across('ring', [0, 2], [0.5, -4], [1, -1]),
    hinge('press', [0, 0], [0.41, 0.33], [0.75, -0.16], [1, 0.25]),
    heave('button', [0, 0], [0.49, -3, HEAVE], [0.81, 3], [1, 1]),
  ],
};

const hellToaster: PlayerPlan = {
  id: 'helltoaster',
  facing: -1,
  contact: ['teeth', -24, 5],
  cycle: { stride: 122 },
  joints: [
    ['teeth', 'root', 0, 0, 13, 80, 3],
    ['slab', 'teeth', 1, 0, -30, 52, 1],
    ['coals', 'slab', 2, 10, -5, 63, 0, [144, 144], 0.33],
    ['spark', 'slab', 2, -15, -3, 49, -1, [144, 144], -0.47],
    ['glare', 'slab', 3, -3, -2, 41, 2],
  ],
  run: [
    springboard(8),
    hinge('teeth', [0, 0], [0.34, 0.11], [0.64, -0.15], [0.92, 0], [1, 0]),
    heave(
      'slab',
      [0, 15],
      [0.16, 16, SNAP],
      [0.49, -11, HEAVE],
      [0.84, 16],
      [1, 15],
    ),
    hinge('slab', [0, -0.08], [0.31, 0.16], [0.67, -0.21], [1, -0.08]),
    hinge(
      'coals',
      [0, -0.17],
      [0.22, 0.33],
      [0.45, -0.27],
      [0.81, 0.28],
      [1, -0.17],
    ),
    heave('coals', [0, 2], [0.31, -5], [0.73, 3], [1, 2]),
    hinge(
      'spark',
      [0, -0.19],
      [0.31, 0.17],
      [0.62, -0.27],
      [0.86, 0.08],
      [1, -0.19],
    ),
  ],
  near: [
    heave('slab', [0, 0], [0.31, 2, HEAVE], [0.58, -5], [1, -7]),
    across('glare', [0, 2], [0.53, -4], [1, -1]),
    hinge('glare', [0, -0.11], [0.67, 0.13], [1, -0.09]),
  ],
};

/** A hose inhales a soul, a bell gets hammered and breakfast burns twice. */
export const UNDERTOW = { hauntedVac, deskBell, hellToaster };
