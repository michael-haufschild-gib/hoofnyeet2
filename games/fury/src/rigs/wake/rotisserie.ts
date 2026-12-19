import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { FAR_LIMB, springboard, tread } from '../players/steps';
import { HEAVE, OVERSHOOT } from '../pony-keys';

const emberPig: PlayerPlan = {
  id: 'emberpig',
  facing: -1,
  cycle: { stride: 93 },
  contact: ['snout', -38, 2],
  crown: ['snout', -12, -40],
  joints: [
    ['rump', 'root', 0, 10, -3, 76, 4],
    ['snout', 'rump', 1, -21, 2, 74, 5, [178, 162]],
    ['blaze', 'rump', 3, -9, -3, 80, 0, [126, 244]],
    ['tail', 'rump', 3, 26, 6, 36, 1, [127, 241], 0.71],
    ['fore', 'root', 2, -9, 15, 40, 3, [155, 47]],
    ['wrist', 'root', 2, -3, 15, 40, 2, [155, 47], 0, FAR_LIMB],
    ['heel', 'root', 2, 28, 15, 40, 3, [155, 47]],
    ['hock', 'root', 2, 33, 15, 40, 2, [155, 47], 0, FAR_LIMB],
  ],
  run: [
    ...tread('fore', 'wrist', -0.58, -6, 10, 5, 1),
    ...tread('hock', 'heel', -0.58, -6, 12, 5, 1),
    heave('rump', [0, -4], [0.17, 2], [0.47, -3], [0.67, 2], [1, -4]),
    hinge('rump', [0, 0.07], [0.43, -0.09], [1, 0.07]),
    hinge('snout', [0, -0.11], [0.27, 0.08], [0.55, -0.12], [1, -0.11]),
    hinge('blaze', [0, 0.13], [0.31, 0.28], [0.71, 0.07], [1, 0.13]),
    hinge('tail', [0, 0.33], [0.38, -0.26], [0.86, 0.41], [1, 0.33]),
  ],
  near: [
    across('snout', [0, 0], [0.4, 6, OVERSHOOT], [0.75, -5], [1, -3]),
    hinge('snout', [0, 0], [0.38, 0.27], [0.68, -0.27], [1, -0.11]),
    hinge('blaze', [0, 0], [0.37, -0.24], [0.74, 0.41], [1, 0.28]),
    hinge('tail', [0, 0], [0.49, -0.67], [0.79, 0.46], [1, 0.38]),
  ],
};

const cornCoffin: PlayerPlan = {
  id: 'corncoffin',
  facing: -1,
  cycle: { stride: 132 },
  contact: ['jaw', -45, 1],
  crown: ['grin', -14, -37],
  joints: [
    ['husk', 'root', 3, 4, 14, 86, 0],
    ['cob', 'husk', 0, 0, -21, 122, 1, [144, 144], 0.1],
    ['grin', 'cob', 1, 2, -7, 69, 3, [220, 204], -0.13],
    ['jaw', 'cob', 2, 1, 1, 68, 2, [218, 105], -0.18],
  ],
  run: [
    springboard(13),
    hinge('husk', [0, -0.08], [0.22, 0.11], [0.67, -0.17, HEAVE], [1, -0.08]),
    heave('cob', [0, 0], [0.17, 4], [0.55, -5], [0.89, 0], [1, 0]),
    hinge('cob', [0, 0.11], [0.28, -0.12], [0.75, 0.13], [1, 0.11]),
    hinge('jaw', [0, -0.06], [0.22, 0.12], [0.59, -0.17], [1, -0.06]),
    hinge('grin', [0, -0.02], [0.25, -0.08], [0.73, 0.08], [1, -0.02]),
  ],
  near: [
    hinge('grin', [0, 0], [0.35, 0.26], [0.52, -0.12], [0.77, 0.35], [1, -0.1]),
    hinge('jaw', [0, 0], [0.31, -0.28], [0.55, 0.08], [0.76, -0.44], [1, 0.14]),
    across('jaw', [0, 0], [0.47, -2], [0.79, -7], [1, -3]),
  ],
};

const rotorRib: PlayerPlan = {
  id: 'rotorrib',
  facing: -1,
  cycle: { period: 0.51 },
  contact: ['gasp', -30, 5],
  crown: ['gasp', -6, -54],
  joints: [
    ['rack', 'root', 0, 5, 3, 108, 1],
    ['gasp', 'rack', 1, -22, -2, 80, 3, [173, 174]],
    ['wing', 'rack', 2, 11, -4, 60, 2, [45, 221]],
    ['far', 'rack', 2, -24, -23, -53, 0, [43, 216], 0.33, FAR_LIMB],
    ['halo', 'gasp', 3, -1, -46, 49, 4],
  ],
  run: [
    heave('rack', [0, 4], [0.22, 8], [0.63, -10], [0.81, -7], [1, 4]),
    hinge('rack', [0, 0.03], [0.34, -0.16], [0.7, 0.1], [1, 0.03]),
    hinge('gasp', [0, 0.14], [0.26, -0.08], [0.66, 0.21], [1, 0.14]),
    hinge('wing', [0, -0.09], [0.15, -0.37], [0.52, 0.94], [1, -0.09]),
    hinge('far', [0, 0.06], [0.19, 0.21], [0.59, -0.41], [1, 0.06]),
    hinge('halo', [0, -0.21], [0.36, 0.06], [0.72, -0.42], [1, -0.21]),
  ],
  near: [
    hinge('gasp', [0, 0], [0.41, 0.14], [0.78, -0.26], [1, -0.13]),
    hinge('halo', [0, 0], [0.39, -0.27], [0.72, 0.91], [1, 0.64]),
    across('halo', [0, 0], [0.34, -5], [0.72, 15], [1, 13]),
    heave('halo', [0, 0], [0.37, 2], [0.77, 17], [1, 12]),
  ],
};

/** A boar with its tail alight, a snapping buttered jaw and a rack losing its halo. */
export const ROTISSERIE = { emberPig, cornCoffin, rotorRib };
