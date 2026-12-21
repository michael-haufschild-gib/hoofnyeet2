import { holdPose, tossCel } from './pose';
import type { CartoonCel } from './take';

const DEGREE = Math.PI / 180;
const HOME = { x: 0, y: 0, angle: 0 };
// Offsets from the two painted stars to the centres of the O's on the 816 × 628 sheet.
const RIGHT = { x: 395, y: 84, angle: Math.PI };
const LEFT = { x: 289, y: 43, angle: Math.PI };

function lettering(f: number) {
  const wind = holdPose(f, 4, 8, 8, 12);
  const run = holdPose(f, 8, 13, 13, 19);
  const catchStar = holdPose(f, 14, 17, 17, 22);
  const lean = holdPose(f, 18, 22, 25, 37);
  const arc = holdPose(f, 24, 34, 35, 45);
  const turn = holdPose(f, 30, 40, 49, 57);
  const dip = holdPose(f, 49, 54, 54, 61);
  const lift = holdPose(f, 55, 61, 61, 67);
  return {
    x:
      -32 * wind +
      39 * run -
      9 * catchStar +
      14 * lean -
      17 * turn -
      18 * dip +
      8 * lift,
    y:
      7 * wind -
      9 * run +
      8 * catchStar +
      5 * lean -
      2 * arc +
      4 * turn +
      8 * dip -
      2 * lift,
    angle:
      DEGREE *
      (-1.6 * wind +
        2.8 * run +
        1.7 * lean -
        1.15 * arc -
        0.4 * turn -
        dip +
        0.7 * lift),
    shear: DEGREE * (-2.6 * wind + 3.6 * run - 1.6 * dip),
  };
}

function star(f: number, part: 'high' | 'low') {
  // Last in, first out. The bigger star takes the longer flight to the far O.
  const low = part === 'low';
  const delay = low ? 3 : 0;
  const release = 54 - delay;
  const t = f - delay;
  const back = f - release;
  const seated = holdPose(f, 7 + delay, 16 + delay, release, release + 11);
  const draw = holdPose(t, 4, 7, 7, 10);
  const dip = holdPose(t, 14, 16, 16, 20);
  const push = holdPose(back, -2, 0, 0, 2);
  const land = holdPose(back, 9, 11, 11, 15);
  // The high star has little room below it. Let it wind up sideways instead.
  const recoil = draw + land;
  const dx = low ? 14 * draw + 8 * land : 18 * recoil;
  const dy = low ? 18 * draw + 11 * land : recoil;
  const twist = low ? 22 * draw + 17 * land : 11 * recoil;
  const p = tossCel(HOME, low ? LEFT : RIGHT, seated, low ? 131 : 79);
  return {
    x: p.x - dx + 8 * dip + 6 * push,
    y: p.y + dy + 15 * dip + 15 * push,
    angle: p.angle + DEGREE * (23 * dip + 16 * push - twist),
    size: 1 + seated * (low ? 0.5 : 0.1),
  };
}

/** On the hungry lamb's ticket the wordmark watches its fleece fly onto Buttercup. */
export function titleBilling({ t, ticket, wool, camera }: CartoonCel) {
  const f = Math.round(t * 24);
  if (ticket % 3 !== 1 || f <= 4 || f >= 70) return undefined;
  // On a phone the film plays below the sign. In landscape it plays to the right.
  const x = 480 + (wool.x - camera.x) * camera.z;
  const y = 320 + (wool.y - camera.y) * camera.z;
  const watch = holdPose(f, 15, 20, 49, 54);
  return {
    sign: lettering(f),
    high: star(f, 'high'),
    low: star(f, 'low'),
    above: { x: watch * ((x - 500) / 14), y: watch * ((y + 17) / 21) },
    beside: { x: watch * (9 + (x - 400) / 45), y: watch * ((y - 217) / 15) },
    leftDegrees:
      32 * holdPose(f, 6, 13, 13, 20) - 27 * holdPose(f, 52, 58, 58, 66),
    rightDegrees:
      -29 * holdPose(f, 10, 17, 17, 24) + 31 * holdPose(f, 55, 61, 61, 69),
  };
}
