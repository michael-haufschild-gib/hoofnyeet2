import { type CastJoint, heave, hinge } from '../joints';
import { springboard } from '../players/steps';
import { HEAVE, SNAP } from '../pony-keys';

/** Two turns slide past one another so the spring can extend without stretching the steel. */
export const COIL_SEAT: readonly CastJoint[] = [
  ['foot', 'root', 0, 0, 43, 47, 1, [144, 248]],
  ['seat', 'foot', 0, 0, -18, 43, 0],
];

/** The seat compresses against the floor, pushes off, then rings once before landing. */
export function coilStride(lift: number, push: number, lean: number) {
  return [
    springboard(lift),
    hinge('foot', [0, -0.04], [0.28, lean], [0.74, -lean], [1, -0.04]),
    heave(
      'seat',
      [0, -2],
      [0.11, 1, SNAP],
      [0.36, -push, HEAVE],
      [0.62, -4],
      [0.78, -8],
      [1, -2],
    ),
    hinge('seat', [0, 0], [0.45, -lean], [0.64, lean], [1, 0]),
  ];
}
