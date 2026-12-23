import { across, heave, hinge } from '../joints';

/** A leg on the far side reads as a different limb even mid-stride. */
export const FAR_LIMB = 0xcfb3d9ff;

// The foot travels at four times the signed swing and reach per cycle while
// planted. Match that speed at both ends of the arc, through the loop seam.
const PUSH_OFF = [0.35, 0.65, 0.67, 1] as const;
const PASS = [0.36, 0, 0.64, 1] as const;
const PLANT = [1 / 3, 0, 0.6875, 0] as const;
const DRAW_BACK = [0.275, -0.2, 0.65, 1] as const;
const ROLL = [1 / 3, 0, 2 / 3, 1 / 3] as const;

/**
 * Two planted feet. Reach is the slide of the hip in front of the shoulder,
 * signed like the swing. The toe and heel heights account for the shape of
 * each shoe, so it can roll on the floor instead of sweeping through it.
 */
export function tread(
  a: string,
  b: string,
  swing: number,
  reach: number,
  lift: number,
  heel: number,
  toe: number,
) {
  // The ankle falls 30% of its lift in 15% of a stride. Carry its velocity
  // through the last 13%, braking only as the heel takes the weight.
  const fall = lift * 0.7;
  const drop = fall + heel;
  const land = [
    1 / 3,
    drop > 0 ? (0.52 * lift) / (3 * drop) : 0,
    2 / 3,
    1,
  ] as const;
  return [
    hinge(
      a,
      [0, -swing, 'linear'],
      [0.5, swing, PUSH_OFF],
      [0.63, 1.28 * swing, PASS],
      [0.92, -1.1 * swing, PLANT],
      [1, -swing],
    ),
    hinge(
      b,
      [0, swing, PUSH_OFF],
      [0.13, 1.28 * swing, PASS],
      [0.42, -1.1 * swing, PLANT],
      [0.5, -swing, 'linear'],
      [1, swing],
    ),
    heave(
      a,
      [0, heel],
      [0.25, 0],
      [0.5, toe],
      [0.72, -lift, ROLL],
      [0.87, -fall, land],
      [1, heel],
    ),
    heave(
      b,
      [0, toe],
      [0.22, -lift, ROLL],
      [0.37, -fall, land],
      [0.5, heel],
      [0.75, 0],
      [1, toe],
    ),
    across(
      a,
      [0, reach, 'linear'],
      [0.5, -reach, DRAW_BACK],
      [0.9, reach * 1.2, ROLL],
      [1, reach],
    ),
    across(
      b,
      [0, -reach, DRAW_BACK],
      [0.4, reach * 1.2, ROLL],
      [0.5, reach, 'linear'],
      [1, -reach],
    ),
  ];
}

// Carry the raised leg around one arc. The heel keeps moving beyond
// the hip, through the crossing, and back under the body before it plants.
const HIGH_STEP = [0.47, -0.47, 0.8, 1.2] as const;
const TUCK = [0.375, 0.3, 0.69, 1] as const;
const EXTEND = [0.4, 0, 0.64, 1] as const;
const HEEL = [0.33, 0, 0.7, 0.68] as const;

/** While the shoe is down, its heel travels back under the body. Its mate lifts clear. */
export function strut(step: number, kick: number, lift: number) {
  return [
    across('shoe', [0, -step, 'linear'], [0.5, step, HIGH_STEP], [1, -step]),
    across('boot', [0, step, HIGH_STEP], [0.5, -step, 'linear'], [1, step]),
    hinge(
      'shoe',
      [0, kick, 'linear'],
      [0.5, -kick, TUCK],
      [0.64, -kick * 1.7, EXTEND],
      [0.92, kick * 1.3, HEEL],
      [1, kick],
    ),
    hinge(
      'boot',
      [0, -kick, TUCK],
      [0.14, -kick * 1.7, EXTEND],
      [0.42, kick * 1.3, HEEL],
      [0.5, kick, 'linear'],
      [1, -kick],
    ),
    heave('shoe', [0, 1], [0.26, 0], [0.5, -3], [0.73, -lift], [1, 1]),
    heave('boot', [0, -3], [0.23, -lift], [0.5, 1], [0.76, 0], [1, -3]),
  ];
}

/** The pause at ground level sells the push against the next hop. */
export function springboard(lift: number) {
  return heave(
    'root',
    [0, 0],
    [0.12, 1, [0.33, 0.66, 0.66, 1]],
    [0.52, -lift, [0.33, 0, 0.66, 0.33]],
    [0.93, 1],
    [1, 0],
  );
}
