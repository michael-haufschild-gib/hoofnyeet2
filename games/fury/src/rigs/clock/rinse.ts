import { across, heave, hinge } from '../joints';
import { springboard } from '../players/steps';
import type { PlayerPlan } from '../players/repertory';
import { EARLY_SWEEP, LATE_SWEEP, OVERSHOOT, SNAP } from '../pony-keys';

const timeMachine: PlayerPlan = {
  id: 'timemachine',
  facing: -1,
  contact: ['clock', -27, 3],
  cycle: { stride: 131 },
  joints: [
    ['clock', 'root', 0, 0, -6, 79, 1],
    ['bolt', 'clock', 2, -3.5, 5, 56, 2, [142, 144]],
    ['arc', 'clock', 3, -1, -28, 55, 3, [142, 141], -0.085],
    ['claw', 'clock', 1, -17, 20, 40, 0, [118, 38]],
    ['grip', 'clock', 1, 17, 20, -40, 0, [118, 38]],
  ],
  run: [
    springboard(13),
    hinge('clock', [0, 0], [0.46, -0.12], [0.81, 0.09], [1, 0]),
    hinge(
      'bolt',
      [0, -0.28, LATE_SWEEP],
      [0.44, 1.1, EARLY_SWEEP],
      [0.74, -1.16],
      [1, -0.28],
    ),
    hinge('arc', [0, 0.02], [0.42, -0.06], [0.77, 0.066], [1, 0.02]),
    across('arc', [0, -0.75], [0.27, 1], [0.55, -1], [0.79, 1], [1, -0.75]),
    hinge(
      'claw',
      [0, 0.02],
      [0.14, 0.19, LATE_SWEEP],
      [0.57, 1.26],
      [0.83, 0.06],
      [1, 0.02],
    ),
    hinge('grip', [0, -0.09], [0.37, -0.79], [0.58, 0.35], [1, -0.09]),
  ],
  near: [
    hinge('bolt', [0, 0], [0.5, 1.1, EARLY_SWEEP], [1, -Math.PI]),
    hinge('claw', [0, 0.14], [0.6, -0.17], [1, 0.38]),
    heave('arc', [0, 0], [0.65, -0.75], [1, 0]),
  ],
};

const washer: PlayerPlan = {
  id: 'washer',
  facing: -1,
  contact: ['port', -17, 4],
  cycle: { period: 0.74 },
  joints: [
    ['tub', 'root', 0, -1, 3, 102, 0],
    // Pin the glass over the door painted ajar. Only the suds ride
    // the rocking drum and its kick socket.
    ['port', 'tub', 3, -9, 4, 29, 2, [190, 51]],
    ['glass', 'tub', 1, -12, 4, 79, 1],
    ['bacon', 'glass', 2, -1.5, 0, 51, 3],
    ['foam', 'bacon', 3, 12, 10, -19, 4, [125, 133]],
  ],
  run: [
    hinge(
      'tub',
      [0, -0.05],
      [0.29, 0.045],
      [0.47, -0.06],
      [0.72, 0.04],
      [1, -0.05],
    ),
    hinge('port', [0, 0.31], [0.27, 0.6], [0.64, -0.54], [1, 0.31]),
    hinge(
      'bacon',
      [0, 0, 'linear'],
      [0.76, -4.97, [0.35, 0.42, 0.65, 0.58]],
      [1, -Math.PI * 2],
    ),
    heave('bacon', [0, 0.5], [0.26, -1], [0.61, 1], [0.87, -0.6], [1, 0.5]),
    across('foam', [0, -2], [0.37, 2.4], [0.77, -3.2], [1, -2]),
  ],
  near: [
    across('port', [0, 2], [0.58, 4, OVERSHOOT], [1, -7]),
    across('bacon', [0, 0.2], [0.6, 0.4], [1, -1]),
    hinge('bacon', [0, 0], [0.44, -0.76, [0.38, 0, 0.69, 0.58]], [1, 1.1]),
    heave('foam', [0, 1], [0.48, -0.6, EARLY_SWEEP], [1, 3]),
  ],
};

const snooze: PlayerPlan = {
  id: 'snooze',
  facing: -1,
  contact: ['lids', -21, 0],
  cycle: { period: 0.57 },
  joints: [
    ['body', 'root', 0, 2, 5, 79, 1],
    ['lids', 'body', 1, -5, -17, 77, 3, [144, 171]],
    ['cap', 'lids', 2, -5, -27, 58, 4, [99, 190], -0.19],
    ['nearWing', 'body', 3, 21, -7, 53, 2, [227, 68], -0.76],
    ['tip', 'body', 3, -22, -7, -52, 0, [227, 68], 0.76],
  ],
  run: [
    heave('body', [0, 0], [0.18, 3], [0.62, -12], [1, 0]),
    hinge('lids', [0, -0.18], [0.48, 0.12], [0.77, -0.07], [1, -0.18]),
    heave('lids', [0, 0], [0.33, -6], [0.7, 5], [1, 0]),
    hinge('cap', [0, 0.09], [0.28, -0.21], [0.67, 0.17], [1, 0.09]),
    hinge(
      'nearWing',
      [0, -1.27],
      [0.22, -1.64, EARLY_SWEEP],
      [0.57, 0.47],
      [1, -1.27],
    ),
    hinge(
      'tip',
      [0, 1.36],
      [0.21, 1.57, EARLY_SWEEP],
      [0.54, -0.41],
      [1, 1.36],
    ),
  ],
  near: [
    across('lids', [0, 3], [0.5, -2], [1, -8]),
    hinge('lids', [0, -0.07], [0.59, -0.19, SNAP], [1, 0.23]),
    hinge('cap', [0, 0], [0.52, 0.27], [1, -0.28]),
  ],
};

/** Claws snatch, a spin cycle goes whole hog, and an owl tries to nap through it. */
export const RINSE = { timeMachine, washer, snooze };
