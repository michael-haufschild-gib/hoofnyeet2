import { across, heave, hinge, reveal } from '../../rigs/joints';
import type { PlayerPlan } from '../../rigs/players/repertory';
import type { ActorId } from '../../sim/content/roster';
import type { FuryArt } from '../art';

/** Every third litter fields one point guard. Its siblings still fly and sing. */
export function shootsHoops(stop: number, actor: ActorId) {
  return actor === 'piggy' && stop % 6 === 3;
}

/** Head and ball pivot independently, so the slot can spin underneath a legible face. */
export function hogballKit(art: FuryArt) {
  return [
    art.cutout('halftime', 6),
    art.cutout('halftime', 7),
    art.cutout('spares', 6),
    art.actor('piggy', 3),
  ];
}

/** A dribbling pig with a loose jaw. The strike socket rides the painted snout. */
export const HOGBALL: PlayerPlan = {
  id: 'hogball',
  facing: -1,
  cycle: { period: 0.46 },
  contact: ['snout', -15, 8],
  joints: [
    ['leather', 'root', 0, 11, -1, 116, 1, [119, 144]],
    ['snout', 'root', 1, -25, -5, 68, 3],
    ['stilts', 'root', 2, 1, 20, 62, 0, [144, 45]],
    ['change', 'root', [null, 3], 15, -37, 27, 2],
  ],
  run: [
    heave('root', [0, 3], [0.36, -22], [0.53, -23], [0.93, 3], [1, 3]),
    hinge('leather', [0, 0, 'linear'], [1, -Math.PI * 2]),
    heave('stilts', [0, -14], [0.32, 1], [0.61, -4], [0.92, -15], [1, -14]),
    hinge('stilts', [0, -0.22], [0.3, 0.4], [0.85, -0.3], [1, -0.22]),
    hinge('snout', [0, -0.21], [0.31, 0.13], [0.66, 0.24], [1, -0.21]),
    heave('snout', [0, 8], [0.2, 2], [0.59, -6], [0.88, 2], [1, 8]),
    hinge('change', [0, 0, 'linear'], [1, Math.PI * 2]),
    heave('change', [0, 9], [0.23, -26], [0.83, 9], [1, 9]),
  ],
  near: [
    across('snout', [0, 0], [0.6, -3], [1, 2]),
    hinge('snout', [0, 0], [0.65, 0.19], [1, -0.07]),
  ],
  reaction: [
    reveal('change', [0, null], [0.1, 3]),
    heave('snout', [0, 0], [0.42, -4], [1, 3]),
    hinge('snout', [0, 0], [0.4, -0.12], [1, 0.16]),
  ],
};
