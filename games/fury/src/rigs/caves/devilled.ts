import { across, heave, hinge } from '../joints';
import { FAR_LIMB, springboard, strut } from '../players/steps';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const fossil: PlayerPlan = {
  id: 'fossil',
  facing: -1,
  contact: ['amber', -32, 2],
  cycle: { period: 1 / 2.2 },
  joints: [
    ['amber', 'root', 0, 0, -1, 101, 1],
    ['coil', 'amber', 1, 7, -4, 77, 2],
    ['orb', 'amber', 2, -14, -10, 51, 4],
    ['jaw', 'amber', 3, 14, 11, 66, 3, [222, 111]],
  ],
  run: [
    hinge('amber', [0, 0.06], [0.41, -0.05], [0.73, 0.09], [1, 0.06]),
    hinge('coil', [0, -0.27], [0.56, 0.48], [1, -0.27]),
    heave('orb', [0, 2], [0.22, -4], [0.7, 4], [1, 2]),
    hinge('orb', [0, -0.31], [0.35, 0.42], [0.82, -0.28], [1, -0.31]),
    hinge(
      'jaw',
      [0, 0.1],
      [0.28, -0.26, HEAVE],
      [0.54, 0.14, SNAP],
      [0.73, -0.27],
      [1, 0.1],
    ),
  ],
  near: [
    across('orb', [0, 5], [0.53, 0], [0.77, -5], [1, -4]),
    heave('jaw', [0, 0], [0.47, 2, SNAP], [1, -1]),
    across('coil', [0, 0], [0.36, 3], [1, 0]),
  ],
};

const balletLeg: PlayerPlan = {
  id: 'balletleg',
  facing: -1,
  contact: ['skull', -12, 0],
  cycle: { stride: 138 },
  joints: [
    ['toe', 'root', 1, 2, 5, 47, 1, [132, 23]],
    ['tutu', 'root', 0, 0, 1, 82, 3],
    ['skull', 'tutu', 2, -6, -27, 50, 4],
    ['salute', 'tutu', 3, -18, -4, 46, 2, [149, 226], -0.47],
  ],
  run: [
    springboard(14),
    hinge(
      'toe',
      [0, -0.14],
      [0.15, -0.21],
      [0.49, 0.79],
      [0.72, 0.32],
      [0.95, -0.09],
      [1, -0.14],
    ),
    hinge('tutu', [0, 0.03], [0.35, -0.09], [0.67, 0.23], [1, 0.03]),
    hinge('skull', [0, 0.11], [0.47, -0.22], [0.83, 0.17], [1, 0.11]),
    hinge('salute', [0, -0.27], [0.34, -0.64], [0.58, 0.09], [1, -0.27]),
    heave('tutu', [0, 3], [0.39, -3], [0.93, 4], [1, 3]),
  ],
  near: [
    across('salute', [0, 0], [0.52, -3, HEAVE], [0.7, -11], [1, -10]),
    hinge(
      'salute',
      [0, -0.55],
      [0.45, -0.36, SNAP],
      [0.74, 0.42, OVERSHOOT],
      [1, 0.31],
    ),
    hinge('skull', [0, 0], [0.52, -0.1], [1, 0.27]),
  ],
};

const hamletHen: PlayerPlan = {
  id: 'hamlethen',
  facing: -1,
  contact: ['yorick', 21, -27],
  cycle: { stride: 89 },
  joints: [
    ['ruff', 'root', 0, 5, 5, 70, 2],
    ['soliloquy', 'ruff', 1, -2, -19, -65, 3, [140, 201]],
    ['yorick', 'ruff', 2, -12, 5, -49, 4, [63, 218], -0.68],
    ['shoe', 'root', 3, -6, 17, 36, 1, [184, 37]],
    ['boot', 'root', 3, 12, 17, 36, 0, [184, 37], 0, FAR_LIMB],
  ],
  run: [
    ...strut(8, 0.4, 10),
    heave('ruff', [0, 1], [0.23, -4], [0.5, 1], [0.72, -5], [1, 1]),
    hinge('soliloquy', [0, -0.11], [0.43, 0.18], [0.72, -0.16], [1, -0.11]),
    hinge('yorick', [0, -0.12], [0.31, 0.23], [0.62, -0.24], [1, -0.12]),
  ],
  near: [
    hinge('yorick', [0, -0.13], [0.43, 0.31], [0.61, 0.45, HEAVE], [1, -0.31]),
    across('yorick', [0, 0], [0.48, -6], [1, -8]),
    hinge('soliloquy', [0, 0], [0.33, -0.22], [0.61, 0.23], [1, -0.1]),
  ],
};

/** A furious ammonite, an en pointe salute and a chicken who knew Yorick well. */
export const DEVILLED = { fossil, balletLeg, hamletHen };
