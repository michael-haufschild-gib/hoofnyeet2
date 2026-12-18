import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const cabinet: PlayerPlan = {
  id: 'cabinet',
  facing: -1,
  contact: ['drawer', 17, 4],
  cycle: { stride: 128 },
  joints: [
    ['safe', 'root', 0, 1, 2, -87, 2],
    ['drawer', 'safe', 1, 13, 7, 52, 3],
    ['notice', 'drawer', 3, 0, -9, 34, 4, [139, 191]],
    ['axle', 'root', 2, -24, 33, -29, 2],
    ['trailer', 'root', 2, 26, 34, -26, 2],
  ],
  run: [
    heave('safe', [0, -1], [0.31, 2], [0.6, -1], [0.8, 1], [1, -1]),
    hinge('safe', [0, 0.08], [0.44, -0.07], [1, 0.08]),
    across('drawer', [0, -3, HEAVE], [0.54, 7], [1, -3]),
    heave('drawer', [0, 0], [0.49, 4], [1, 0]),
    hinge(
      'notice',
      [0, -0.41],
      [0.34, 0.48],
      [0.61, -0.17],
      [0.86, 0.23],
      [1, -0.41],
    ),
    hinge('axle', [0, -0.13], [0.5, 0.12], [1, -0.13]),
    hinge(
      'trailer',
      [0, 0.15],
      [0.27, -0.15],
      [0.6, 0.11],
      [0.79, -0.15],
      [1, 0.15],
    ),
  ],
  near: [
    across('drawer', [0, 1], [0.4, -2, HEAVE], [0.72, 13, OVERSHOOT], [1, 6]),
    heave('notice', [0, 0], [0.54, -2], [0.73, -13, HEAVE], [1, -2]),
    hinge('drawer', [0, 0], [0.66, 0.15], [1, -0.08]),
  ],
};

const copier: PlayerPlan = {
  id: 'copier',
  facing: -1,
  contact: ['jaws', 27, 14],
  cycle: { period: 0.64 },
  joints: [
    ['jaws', 'root', 0, 0, 7, -82, 2],
    ['flap', 'jaws', 1, -30, -21, 74, 1, [37, 177], -0.08],
    ['smooch', 'jaws', 2, 26, -15, -51, 3, [196, 114]],
    ['tongue', 'jaws', 3, 20, 3, -55, 4, [239, 115]],
  ],
  run: [
    hinge('jaws', [0, 0.02], [0.52, -0.07], [0.73, 0.04], [1, 0.02]),
    hinge(
      'flap',
      [0, 0.27],
      [0.42, -0.42, HEAVE],
      [0.7, 0.35, SNAP],
      [1, 0.27],
    ),
    across('smooch', [0, -12], [0.39, 8], [0.7, -14], [1, -12]),
    hinge('smooch', [0, 0.08], [0.38, -0.66], [0.73, 0.13], [1, 0.08]),
    hinge('tongue', [0, 0.06], [0.25, 0.25], [0.69, -0.41], [1, 0.06]),
    heave('tongue', [0, 1], [0.5, -5], [0.83, 4], [1, 1]),
  ],
  near: [
    across('tongue', [0, -4], [0.5, -8, HEAVE], [0.73, 9], [1, 4]),
    hinge('tongue', [0, 0], [0.69, 0.17], [1, -0.29]),
    hinge('flap', [0, 0], [0.49, -0.2], [0.88, 0.21], [1, 0.16]),
  ],
};

const printer: PlayerPlan = {
  id: 'printer',
  facing: -1,
  contact: ['case', -28, 3],
  cycle: { stride: 111 },
  joints: [
    ['case', 'root', 0, 1, 11, 90, 2],
    ['warrant', 'case', 1, -11, 6, 50, 4, [163, 76], 0.13],
    ['lamp', 'case', 2, 23, -25, 30, 3, [143, 201]],
    ['alarm', 'case', 3, -9, -12, 45, 5],
  ],
  run: [
    hinge('case', [0, 0], [0.32, -0.08], [0.7, 0.06], [1, 0]),
    heave('case', [0, 0], [0.33, -6], [0.61, -3, HEAVE], [0.84, 1], [1, 0]),
    hinge(
      'lamp',
      [0, 0.21],
      [0.39, -0.16],
      [0.54, 0.06],
      [0.78, -0.2],
      [1, 0.21],
    ),
    across('warrant', [0, 3], [0.5, -9, HEAVE], [0.85, 6], [1, 3]),
    hinge('warrant', [0, 0.32], [0.65, -0.16], [0.93, 0.23], [1, 0.32]),
    heave('alarm', [0, 2], [0.26, -3], [0.57, 2], [0.81, -2], [1, 2]),
  ],
  near: [
    across('alarm', [0, 3], [0.53, -6], [0.78, 2], [1, -7]),
    hinge('alarm', [0, 0], [0.56, 0.28], [1, -0.22]),
    across('warrant', [0, 4], [0.45, 5, SNAP], [0.78, -10], [1, -4]),
    hinge('warrant', [0, 0], [0.47, 0, HEAVE], [1, 0.61]),
  ],
};

/** Flying notices, a photocopied kiss and a man screaming his way out of a printer. */
export const JAMMED = { cabinet, copier, printer };
