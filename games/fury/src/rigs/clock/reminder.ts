import { across, heave, hinge } from '../joints';
import { springboard } from '../players/steps';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const loudClock: PlayerPlan = {
  id: 'loudclock',
  facing: -1,
  contact: ['horn', -40, 0],
  cycle: { stride: 109 },
  joints: [
    ['dial', 'root', 0, 7, 8, 85, 2],
    ['horn', 'dial', 1, -14, 15, 60, 3, [238, 157], 0.08],
    ['rage', 'dial', 2, -6, -4, 64, 4],
    ['rattle', 'dial', 3, -20, -23, 44, 0, [144, 230]],
    ['clatter', 'dial', 3, 15, -25, -42, 1, [144, 230]],
  ],
  run: [
    springboard(10),
    hinge('dial', [0, 0], [0.37, -0.12], [0.7, 0.15], [1, 0]),
    hinge(
      'rattle',
      [0, -0.56],
      [0.29, 0.27],
      [0.65, -0.72],
      [0.82, -0.22],
      [1, -0.56],
    ),
    hinge('clatter', [0, 0.66], [0.46, -0.24], [0.76, 0.84], [1, 0.66]),
    heave('rage', [0, 4], [0.18, -5], [0.64, -2], [0.86, 6], [1, 4]),
    across('horn', [0, 5], [0.26, 7, SNAP], [0.58, -6], [0.94, 6], [1, 5]),
    hinge('horn', [0, 0.09], [0.52, 0.39], [1, 0.09]),
  ],
  near: [
    across('horn', [0, 5], [0.42, 7, SNAP], [0.77, -7], [1, -6]),
    hinge('horn', [0, 0], [0.43, -0.15, HEAVE], [1, 0.15]),
    across('rage', [0, -2], [0.59, 5, SNAP], [1, -7]),
    hinge('rage', [0, 0], [0.6, 0.17], [1, -0.19]),
  ],
};

const lieIn: PlayerPlan = {
  id: 'liein',
  facing: -1,
  contact: ['yawn', -23, -1],
  cycle: { period: 0.91 },
  joints: [
    ['pillow', 'root', 2, 4, 19, 75, 1],
    ['yawn', 'pillow', 0, -5, -10, 77, 2, [144, 210]],
    ['nightcap', 'yawn', 1, -4, -41, 63, 4, [103, 177], -0.24],
    ['snot', 'yawn', 3, -6, -21, -46, 3, [42, 177], 0.32],
  ],
  run: [
    hinge('pillow', [0, -0.1], [0.5, 0.16], [1, -0.1]),
    hinge('yawn', [0, -0.25], [0.56, 0.47, HEAVE], [0.8, -0.38], [1, -0.25]),
    heave('yawn', [0, 2], [0.55, -5, HEAVE], [0.85, 5], [1, 2]),
    hinge('nightcap', [0, -0.08], [0.4, 0.23], [0.77, -0.17], [1, -0.08]),
    hinge('snot', [0, -0.03], [0.45, -0.4, SNAP], [0.75, 0.37], [1, -0.03]),
    across('snot', [0, 3], [0.43, 6, OVERSHOOT], [0.72, -8], [1, 3]),
  ],
  near: [
    hinge('nightcap', [0, -0.09], [0.54, 0.45], [1, -0.11]),
    across('yawn', [0, 8], [0.55, 4], [1, -5]),
    heave('snot', [0, 3], [0.49, 1, SNAP], [1, -7]),
  ],
};

const cuckooKing: PlayerPlan = {
  id: 'cuckooking',
  facing: -1,
  contact: ['bird', -15, -7],
  cycle: { stride: 133 },
  joints: [
    ['castle', 'root', 0, 8, 7, 83, 1],
    ['bird', 'castle', 1, -17, 4, 77, 3, [162, 207]],
    ['crown', 'bird', 2, 8, -35, 43, 4, [151, 251], 0.1],
    ['prize', 'bird', 3, -20, -7, 51, 2, [185, 42]],
  ],
  run: [
    springboard(12),
    hinge('castle', [0, 0], [0.44, -0.13], [0.74, 0.07], [1, 0]),
    hinge('bird', [0, -0.08], [0.22, 0.33], [0.64, -0.4], [1, -0.08]),
    heave('bird', [0, 4], [0.38, -5], [0.71, 2], [1, 4]),
    hinge('prize', [0, 0.71], [0.39, -0.4], [0.8, 0.86], [1, 0.71]),
    hinge('crown', [0, 0.26], [0.38, -0.23], [0.74, 0.32], [1, 0.26]),
    heave('crown', [0, 0], [0.39, 1], [0.61, -4], [1, 0]),
  ],
  near: [
    across('bird', [0, 4], [0.46, 9, SNAP], [0.81, -11], [1, -10]),
    hinge('bird', [0, 0.02], [0.46, 0.16], [1, -0.13]),
    hinge('prize', [0, 0.14], [0.48, -0.33, HEAVE], [1, 0.65]),
  ],
};

/** A megaphone, a snot balloon and a crowned cuckoo flinging a gold watch by the chain. */
export const REMINDER = { loudClock, lieIn, cuckooKing };
