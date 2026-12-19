import { across, heave, hinge, reveal } from '../joints';
import { NIGHTSHIFT } from '../barn/nightshift';
import { SNAP } from '../pony-keys';
import { stretch } from '../matinee/shape';
import type { PlayerPlan } from './repertory';

/** The femur meets the brass horseshoe at this point in every stride. */
export const LID_STRIKE = 0.42;

const bones = NIGHTSHIFT.skeleton;

/** The same runner as in the funeral procession, armed with his own thigh. */
export const DRUMMER: PlayerPlan = {
  ...bones,
  id: 'coffin-drummer',
  contact: ['lid', 13, 0],
  crown: ['skull', 0, -48],
  joints: [
    ...bones.joints,
    ['jaw', 'skull', 6, 8, -15, -32, 5, [253, 78]],
    ['lid', 'cage', 4, 31, 18, 59, 4],
    ['thigh', 'cage', 5, -20, 14, 62, 5, [56, 144]],
    ['rack', 'cage', [null, 7], -4, 4, 58, 6],
  ],
  run: [
    ...bones.run,
    heave('skull', [0, -4], [LID_STRIKE, -8], [1, -4]),
    hinge('jaw', [0, 0.24], [0.35, 0.89], [0.6, 0.19], [1, 0.24]),
    hinge(
      'thigh',
      [0, -0.62],
      [0.27, -1.45, SNAP],
      [LID_STRIKE, 0.1],
      [0.61, -0.3],
      [0.72, -0.12],
      [1, -0.62],
    ),
    across('thigh', [0, 2], [0.27, -9], [LID_STRIKE, 8], [0.62, 0], [1, 2]),
    hinge(
      'lid',
      [0, -0.08],
      [LID_STRIKE, -0.08, SNAP],
      [0.5, 0.22],
      [0.59, -0.24],
      [0.73, -0.06],
      [1, -0.08],
    ),
    across('lid', [0, 0], [LID_STRIKE, 0, SNAP], [0.5, 5], [0.64, -2], [1, 0]),
  ],
  reaction: [
    // The skull rides the drive itself. Leave the length of the stick trailing behind it.
    across('root', [0, 0], [0.17, 0], [0.58, 54], [1, 56]),
    across('lid', [0, 0], [0.18, -18], [0.5, 1], [1, 32]),
    hinge('lid', [0, 0], [0.24, 0.78], [0.63, -0.33], [1, -0.08]),
    heave('lid', [0, 0], [0.26, -8], [1, -14]),
    across(
      'thigh',
      [0, 0],
      [0.15, 4, SNAP],
      [0.55, -25],
      [0.78, -21],
      [1, -20],
    ),
    heave('thigh', [0, 0], [0.29, -11], [1, -10]),
    stretch(
      'thigh',
      'scaleX',
      [0, 1],
      [0.22, 0.91],
      [0.59, 2.43],
      [0.81, 2.1],
      [1, 2.14],
    ),
    reveal('rack', [0, null], [0.29, 7]),
    reveal('cage', [0, 0], [0.29, null]),
    across('rack', [0, 0], [0.29, 0, SNAP], [0.62, 17], [1, 11]),
    hinge('rack', [0, 0], [0.29, 0], [0.63, -0.34], [1, 0.05]),
    across('skull', [0, 0], [0.09, -4], [0.58, -91], [0.82, -83], [1, -86]),
    heave('skull', [0, 0], [0.28, -9], [0.6, 31], [1, 26]),
    hinge('skull', [0, 0], [0.52, -0.57], [0.79, 0.17], [1, -0.15]),
    hinge('jaw', [0, 0], [0.32, 0.94], [0.71, 0.08], [1, 0.65]),
    hinge('knee', [0, 0], [0.44, -1.33], [1, -0.68]),
    hinge('hock', [0, 0], [0.52, -0.68], [1, -1.42]),
    hinge('toe', [0, 0], [0.52, -0.12], [1, -1.1]),
    hinge('sole', [0, 0], [0.34, -1.19], [1, -0.55]),
    hinge('tail', [0, 0], [0.43, -1.69], [1, -2.39]),
  ],
};

/** Loaded, lobbed or spat back, the stalk keeps wobbling against the same plate. */
export const BROCCOLI: PlayerPlan = {
  id: 'broccoli',
  facing: -1,
  contact: ['floret', -4, -31],
  cycle: { period: 0.45 },
  joints: [
    ['saucer', 'root', 0, 0, 27, 107, 0],
    ['floret', 'saucer', 1, 0, 0, 88, 1, [142, 253]],
  ],
  run: [
    hinge('saucer', [0, 0.13], [0.49, -0.14], [1, 0.13]),
    hinge('floret', [0, 0.04], [0.29, -0.26], [0.74, 0.23], [1, 0.04]),
    heave('floret', [0, 0], [0.38, -8], [0.77, 2], [1, 0]),
    stretch('floret', 'scaleY', [0, 1], [0.44, 1.07], [0.81, 0.92], [1, 1]),
  ],
  near: [],
};
