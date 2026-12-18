import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';
import { springboard } from '../players/steps';

const airliner: PlayerPlan = {
  id: 'airliner',
  facing: -1,
  contact: ['cockpit', -14, 10],
  cycle: { period: 0.78 },
  joints: [
    ['cabin', 'root', 0, 2, 1, 117, 2],
    ['cockpit', 'cabin', 1, -38, -2, 56, 3],
    ['wing', 'cabin', 2, -9, 13, 72, 6, [49, 109]],
    ['aisle', 'cabin', 3, -5, -5, 18, 4],
    ['middle', 'cabin', 3, 8, -5, 19, 5],
    ['window', 'cabin', 3, 22, -5, 17, 4],
  ],
  run: [
    heave('cabin', [0, -8], [0.28, 1], [0.53, -5], [0.7, -2], [1, -8]),
    hinge('cabin', [0, 0.1], [0.39, -0.15], [0.83, 0.14], [1, 0.1]),
    hinge(
      'wing',
      [0, -0.34],
      [0.26, 0.03],
      [0.49, -0.23],
      [0.79, 0.14],
      [1, -0.34],
    ),
    hinge('cockpit', [0, -0.07], [0.36, 0.14], [0.55, -0.17], [1, -0.07]),
    heave('aisle', [0, -2], [0.12, 4, SNAP], [0.31, -6], [0.68, 3], [1, -2]),
    heave('middle', [0, 2], [0.37, 4, SNAP], [0.53, -7], [0.79, 3], [1, 2]),
    heave('window', [0, -1], [0.32, 3], [0.66, 2, SNAP], [0.82, -7], [1, -1]),
  ],
  near: [
    hinge('cabin', [0, 0], [0.47, 0.21, HEAVE], [0.81, -0.18], [1, -0.12]),
    hinge('wing', [0, 0], [0.45, -0.15], [0.78, 0.24], [1, 0.11]),
    hinge('aisle', [0, 0], [0.39, -0.35], [1, -0.57]),
    hinge('window', [0, 0], [0.64, 0.54], [1, 0.36]),
  ],
};

const overEasy: PlayerPlan = {
  id: 'overeasy',
  facing: -1,
  contact: ['yolk', -19, 1],
  cycle: { period: 0.59 },
  joints: [
    ['spill', 'root', 0, 0, 18, 92, 1],
    ['yolk', 'root', 1, -1, -3, 66, 4],
    ['wig', 'yolk', 2, 1, -9, 79, 3],
    ['palms', 'yolk', 3, -1, -8, 105, 2],
  ],
  run: [
    hinge('spill', [0, 0.06], [0.38, -0.07], [0.74, 0.04], [1, 0.06]),
    heave('yolk', [0, 4], [0.14, 6, SNAP], [0.49, -10], [0.9, 5], [1, 4]),
    hinge('yolk', [0, 0.12], [0.52, -0.16], [1, 0.12]),
    heave('wig', [0, 1], [0.27, 5], [0.55, -6, HEAVE], [0.83, 1], [1, 1]),
    hinge(
      'palms',
      [0, -0.22],
      [0.26, 0.14],
      [0.57, -0.09],
      [0.89, 0.21],
      [1, -0.22],
    ),
    heave('palms', [0, 6], [0.51, -12], [0.93, 7], [1, 6]),
  ],
  near: [
    across('yolk', [0, 5], [0.58, -6], [1, -3]),
    hinge('wig', [0, 0], [0.55, 0.31], [0.83, -0.31], [1, -0.14]),
    heave('wig', [0, 0], [0.63, -5, OVERSHOOT], [1, -2]),
  ],
};

const hamper: PlayerPlan = {
  id: 'hamper',
  facing: -1,
  contact: ['basket', -28, 10],
  cycle: { stride: 104 },
  joints: [
    ['basket', 'root', 0, 0, 4, 95, 2],
    ['lid', 'basket', 1, 32, -10, 78, 1, [238, 98], 0.37],
    ['glare', 'basket', 2, -5, 10, 59, 4],
    ['link', 'basket', 3, -2, -13, 55, 3, [220, 220]],
  ],
  run: [
    springboard(11),
    hinge('basket', [0, 0], [0.3, 0.09], [0.72, -0.14], [0.95, 0], [1, 0]),
    hinge(
      'lid',
      [0, 0.05],
      [0.14, 0, HEAVE],
      [0.5, 0.69],
      [0.91, 0.01],
      [1, 0.05],
    ),
    heave('link', [0, 7], [0.29, 5], [0.59, -2], [0.91, 7], [1, 7]),
    hinge('link', [0, -0.46], [0.43, 0.24], [0.77, -0.14], [1, -0.46]),
    heave('glare', [0, 2], [0.53, -4], [1, 2]),
  ],
  near: [
    across('glare', [0, 5], [0.51, -4], [0.73, -1], [1, -8]),
    hinge('lid', [0, 0], [0.52, 0.33], [1, 0.3]),
    hinge(
      'link',
      [0, 0],
      [0.48, 0.12, HEAVE],
      [0.76, -0.62, OVERSHOOT],
      [1, -0.25],
    ),
  ],
};

/** Turbulence, scrambled justice and a sausage that refuses to lie down. */
export const OVERHEAD = { airliner, overEasy, hamper };
