import { HEAVE, SNAP } from '../pony-keys';
import { across, heave, hinge } from '../joints';
import type { HeadlinerPlan } from './joints';

/** King Bidet III unblocks his throne. A returned stopper unseats his crown. */
export const BIDET: HeadlinerPlan = {
  id: 'bidet',
  front: 1,
  joints: [
    ['porcelain', 'root', 0, -12, -84, 173, 0],
    ['ermine', 'porcelain', 1, 18, -51, 154, 1],
    ['pincer', 'ermine', 4, -26, -15, -121, 2, [52, 225], 0.12],
    ['moustache', 'ermine', 2, 9, -67, 171, 4],
    ['crown', 'moustache', 3, -3, -38, 112, 5, [144, 224], -0.12],
    ['plunger', 'ermine', 5, 9, -15, 119, 3, [41, 209], 0.42],
  ],
  feed: ['plunger', 106, -38],
  flank: ['plunger', 95, -43],
  period: 0.89,
  wear: [
    hinge('crown', [0, 0.35], [0.72, 0.46], [1, 0.35]),
    across('crown', [0, -11], [0.55, -8], [1, -11]),
    hinge('pincer', [0, 0.24], [0.33, -0.07], [0.61, 0.48], [1, 0.24]),
  ],
  idle: [
    hinge('moustache', [0, -0.07], [0.49, 0.04], [1, -0.07]),
    heave('ermine', [0, 0], [0.64, 4], [1, 0]),
    hinge('pincer', [0, -0.19], [0.51, 0.11], [1, -0.19]),
    hinge('plunger', [0, 0.01], [0.35, 0.15], [0.67, -0.08], [1, 0.01]),
    hinge('crown', [0, 0], [0.45, -0.07], [1, 0]),
  ],
  pitch: [
    heave('ermine', [0, 0], [0.42, 20, HEAVE], [0.65, -13], [0.83, 7], [1, 0]),
    hinge(
      'plunger',
      [0, 0],
      [0.37, 0.84],
      [0.51, 0.77, HEAVE],
      [0.68, -0.32],
      [1, 0],
    ),
    hinge('pincer', [0, 0], [0.48, 0.33], [0.78, -0.26], [1, 0]),
    hinge('moustache', [0, 0], [0.49, 0.24], [0.67, -0.21], [1, 0]),
    heave('crown', [0, 0], [0.64, 0], [0.8, -23], [1, 0]),
  ],
  charge: [
    hinge(
      'porcelain',
      [0, 0],
      [0.24, -0.17],
      [0.32, -0.17],
      [0.61, 0.09],
      [1, 0.06],
    ),
    hinge('ermine', [0, 0], [0.29, -0.23], [0.68, 0.14], [1, 0.09]),
    hinge('plunger', [0, 0], [0.24, -0.28], [0.7, 0.37], [1, 0.54]),
    hinge('pincer', [0, 0], [0.28, 0.37], [0.52, -0.36], [1, -0.12]),
    hinge('crown', [0, 0], [0.38, 0.32], [0.57, -0.18], [1, 0.07]),
  ],
  struck: [
    hinge('moustache', [0, 0, SNAP], [0.35, -0.34], [0.74, 0.13], [1, 0]),
    hinge('plunger', [0, 0, SNAP], [0.39, -1.31], [0.69, 0.2], [1, 0]),
    heave('crown', [0, 0, SNAP], [0.4, -48], [0.72, 9], [1, 0]),
    across('crown', [0, 0], [0.41, 26], [1, 0]),
    hinge('crown', [0, 0], [0.4, 0.8], [0.69, -0.29], [1, 0]),
    heave('ermine', [0, 0], [0.39, 18], [1, 0]),
  ],
};
