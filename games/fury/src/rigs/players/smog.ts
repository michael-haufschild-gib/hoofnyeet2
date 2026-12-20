import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from './repertory';

/** The sheep comes out of the exhaust head first, trailing the same dirty fleece as the factory. */
export const SMOG_LAMB: PlayerPlan = {
  id: 'smog-lamb',
  facing: -1,
  contact: ['soot lamb', 14, -5],
  cycle: { period: 0.45 },
  joints: [
    ['plume', 'root', 0, 12, -5, 89, 0, [144, 144], -0.13, 0x594863ff],
    ['cinder', 'plume', 0, 11, 18, -68, 1, [144, 144], 0.48, 0x857a94ff],
    ['ash', 'plume', 0, -20, -14, 82, 2, [144, 144], -0.22, 0x70627cff],
    ['hoof', 'plume', 2, 13, 22, 38, 3, [139, 68], -0.7, 0xada0acff],
    ['soot lamb', 'root', 1, -12, 4, -81, 4],
  ],
  run: [
    hinge('plume', [0, -0.16], [0.44, 0.32], [1, -0.16]),
    hinge(
      'hoof',
      [0, -1.4],
      [0.24, -0.3],
      [0.43, -1.06],
      [0.61, -0.24],
      [1, -1.4],
    ),
    across('cinder', [0, 1], [0.62, 12], [1, 1]),
    heave('ash', [0, 0], [0.34, -6], [0.69, 4], [1, 0]),
    hinge(
      'soot lamb',
      [0, -0.09],
      [0.37, 0.2],
      [0.62, -0.22],
      [0.85, 0.07],
      [1, -0.09],
    ),
  ],
  near: [],
};
