import { across, heave, hinge } from '../joints';
import type { PlayerPlan } from '../players/repertory';
import { HEAVE, OVERSHOOT, SNAP } from '../pony-keys';

const smooch: PlayerPlan = {
  id: 'smooch',
  facing: -1,
  contact: ['silk', -15, -3],
  cycle: { stride: 126 },
  joints: [
    ['silk', 'root', 0, 8, 0, 69, 3],
    ['kiss', 'silk', 1, -10, -21, 52, 5, [141, 220]],
    ['glove', 'silk', 2, -4, -8, 45, 6, [231, 144]],
    ['wave', 'silk', 2, -3, -13, -42, 2, [231, 144], 0.64],
    ['heel', 'root', 3, -6, 10, 43, 1, [223, 69], -0.31],
    ['toe', 'root', 3, 6, 10, 44, 0, [223, 69], -0.32, 0xc0a7d9ff],
  ],
  run: [
    hinge(
      'heel',
      [0, 0.24, 'linear'],
      [0.43, -0.43],
      [0.67, -0.74],
      [0.9, 0.22],
      [1, 0.24],
    ),
    hinge(
      'toe',
      [0, -0.52],
      [0.21, -0.8],
      [0.44, 0.19],
      [0.52, 0.26, 'linear'],
      [1, -0.52],
    ),
    heave('heel', [0, 1], [0.31, -3], [0.61, -9], [1, 1]),
    heave('toe', [0, -3], [0.12, -9], [0.49, 1], [0.79, -3], [1, -3]),
    hinge('silk', [0, -0.07], [0.44, 0.09], [1, -0.07]),
    hinge('kiss', [0, 0.05], [0.31, -0.17], [0.67, 0.16], [1, 0.05]),
    hinge('glove', [0, 0.04], [0.41, 0.39], [0.69, 0.04], [1, 0.04]),
    hinge('wave', [0, 0.34], [0.37, -0.4], [0.77, 0.23], [1, 0.34]),
  ],
  near: [
    hinge('kiss', [0, 0], [0.49, -0.12], [0.77, 0.11], [1, 0.03]),
    hinge('glove', [0, 0], [0.5, 0.07], [0.82, -0.13], [1, -0.1]),
    across('glove', [0, 0], [0.46, 4], [0.77, -6], [1, -6]),
    hinge('wave', [0, 0], [0.45, 0.18], [1, -0.35]),
  ],
};

const panicEgg: PlayerPlan = {
  id: 'panicegg',
  facing: -1,
  contact: ['shell', -28, 5],
  cycle: { period: 0.47 },
  joints: [
    ['shell', 'root', 0, 0, 4, 104, 1],
    ['left', 'shell', 1, -17, -8, 43, 4],
    ['right', 'shell', 1, 16, -9, 45, 3],
    ['gape', 'shell', 2, -6, 18, 48, 5],
    ['cap', 'shell', 3, -1, -29, 91, 2],
  ],
  run: [
    hinge('shell', [0, -0.07], [0.55, 0.08], [1, -0.07]),
    hinge('cap', [0, 0.13], [0.27, -0.2], [0.78, 0.22], [1, 0.13]),
    heave('cap', [0, 2], [0.42, -3, HEAVE], [0.74, 1], [1, 2]),
    heave('left', [0, -2], [0.37, 4], [1, -2]),
    heave('right', [0, 4], [0.29, -3], [0.81, 5], [1, 4]),
    hinge('gape', [0, 0.07], [0.44, -0.19], [1, 0.07]),
  ],
  near: [
    across('left', [0, 1], [0.61, -6], [1, -4]),
    across('right', [0, 0], [0.58, 3], [1, -3]),
    heave('gape', [0, 0], [0.36, -2, OVERSHOOT], [0.78, 3], [1, -3]),
  ],
};

const cake: PlayerPlan = {
  id: 'cake',
  facing: -1,
  contact: ['cream', -22, 9],
  cycle: { period: 0.51 },
  joints: [
    ['tin', 'root', 0, 0, 10, 103, 1],
    ['cream', 'tin', 1, 0, -23, 81, 2],
    ['cherry', 'cream', 2, -3, -22, 37, 3, [98, 203]],
    ['leer', 'cream', 3, -5, 6, 63, 4],
  ],
  run: [
    hinge('tin', [0, 0.08], [0.38, -0.09], [0.83, 0.06], [1, 0.08]),
    hinge('cream', [0, -0.12], [0.47, 0.16], [1, -0.12]),
    heave('cream', [0, 0], [0.5, 4], [0.71, -3], [1, 0]),
    hinge('cherry', [0, 0.43], [0.32, -0.58], [0.77, 0.57], [1, 0.43]),
    heave('leer', [0, 4], [0.47, -2], [0.8, 3], [1, 4]),
  ],
  near: [
    hinge('leer', [0, 0], [0.49, -0.31, SNAP], [0.71, 0.13], [1, 0.08]),
    across('leer', [0, 1], [0.37, 6], [0.62, -5], [1, -4]),
    hinge('cherry', [0, 0], [0.68, -0.39], [1, 0.21]),
  ],
};

/** A kiss from the lady in red. A panicked egg and a smug pie for the other side. */
export const BOUDOIR = { smooch, panicEgg, cake };
