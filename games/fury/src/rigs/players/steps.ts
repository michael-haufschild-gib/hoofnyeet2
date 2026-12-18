import { across, heave, hinge } from '../joints';

/** A leg on the far side reads as a different limb even mid-stride. */
export const FAR_LIMB = 0xcfb3d9ff;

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
  return [
    hinge(
      a,
      [0, -swing, 'linear'],
      [0.5, swing],
      [0.63, 1.28 * swing],
      [0.92, -1.1 * swing],
      [1, -swing],
    ),
    hinge(
      b,
      [0, swing],
      [0.13, 1.28 * swing],
      [0.42, -1.1 * swing],
      [0.5, -swing, 'linear'],
      [1, swing],
    ),
    heave(
      a,
      [0, heel],
      [0.25, 0],
      [0.5, toe],
      [0.72, -lift],
      [0.87, -0.7 * lift],
      [1, heel],
    ),
    heave(
      b,
      [0, toe],
      [0.22, -lift],
      [0.37, -0.7 * lift],
      [0.5, heel],
      [0.75, 0],
      [1, toe],
    ),
    across(
      a,
      [0, reach, 'linear'],
      [0.5, -reach],
      [0.9, reach * 1.2],
      [1, reach],
    ),
    across(
      b,
      [0, -reach],
      [0.4, reach * 1.2],
      [0.5, reach, 'linear'],
      [1, -reach],
    ),
  ];
}

/** While the shoe is down, its heel travels back under the body. Its mate lifts clear. */
export function strut(step: number, kick: number, lift: number) {
  return [
    across('shoe', [0, -step, 'linear'], [0.5, step], [0.67, step], [1, -step]),
    across('boot', [0, step], [0.17, step], [0.5, -step, 'linear'], [1, step]),
    hinge(
      'shoe',
      [0, kick, 'linear'],
      [0.5, -kick],
      [0.64, -kick * 1.7],
      [0.92, kick * 1.3],
      [1, kick],
    ),
    hinge(
      'boot',
      [0, -kick],
      [0.14, -kick * 1.7],
      [0.42, kick * 1.3],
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
