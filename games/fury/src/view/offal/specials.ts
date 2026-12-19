import type { Spillage } from './motion';

/** A heart corkscrews out of a crushed torso and the same flying clod hammers it flat. */
export function heartStamp(p: Spillage) {
  p.toss(p.art.common('carnage/droplet'), 80, [
    [0.049, 0, p.impact, 3.15, 0.4, 0.22],
    [0.14, 4, 74, 3.21, 1, 1.61],
    [0.23, 8, 89, 3.1, 0.76, 0.5],
  ]);
  p.toss(
    p.art.common('carnage/heart'),
    75,
    [
      [0.035, 0, p.impact, -0.45, -1.1, 0.37],
      [0.13, 6, 136, 0.39, -0.82, 1.17],
      [0.19, 8, 145, 0.04, -1, 1, 'outQuad'],
      [0.245, 6, 126, 0.09, -1.2, 0.67],
      [0.37, 2, 12, -0.1, -1.57, 0.28, 'inQuad'],
      [0.405, 2, 8, 0, -1.91, 0.16],
    ],
    0,
  );
  p.toss(p.art.stunt('clod'), 73, [
    [0.04, -7, 21, 0.3, 0.63, 0.4],
    [0.12, -45, 168, 2.49],
    [0.183, 5, 199, 5.6, 1, 1, 'outQuad'],
    [0.245, 6, 166, 6.27, 1, 1, 'inQuad'],
    [0.37, 1, 34, 6.3, 1.09, 0.92, 'inQuad'],
    [0.43, -29, 63, 5.25, 0.85, 0.95, 'outQuad'],
    [0.56, -47, 10, 3.4, 0.65, 0.8, 'inQuad'],
  ]);
  p.splat(0.368, 2, 9);
  for (const sign of [-1, 1]) {
    p.toss(p.art.common('carnage/droplet'), 35, [
      [0.372, sign * 8, 12, -sign * 1.9, 0.74, 0.38],
      [0.42, sign * 34, 27, -sign * 1.63, 1, 1.65],
      [0.518, sign * 60, 9, -sign * 1.01, 1.18, 0.76, 'inQuad'],
    ]);
    p.toss(p.art.common('sprites/eye'), 31, [
      [0.381, sign * 11, 17, 0, -sign * 0.8, 0.52],
      [0.461, sign * 19, 43, sign * 0.48, -sign, 1, 'outQuad'],
      [0.568, sign * 15, 18, 0, -sign * 1.16, 0.88, 'inQuad'],
      [0.665, sign * 15, 19, -sign * 0.1, -sign, 1],
    ]);
  }
}

/** Even after a full trip through the victim, the corn is intact. The dentures want another go. */
export function wholeKernel(p: Spillage, dir: number) {
  p.toss(p.art.common('carnage/heart'), 69, [
    [0.038, 0, p.impact, 0, -dir * 0.66, 0.76],
    [0.101, dir * 14, 105, dir * 0.21, -dir * 1.18, 0.91, 'outQuad'],
    [0.139, dir * 17, 106, dir * 0.37, -dir * 1.4, 0.64],
    [0.172, dir * 20, 91, dir * 1.07, -dir * 0.31, 0.45],
  ]);
  p.splat(0.118, dir * 10, 105);
  p.toss(p.art.stunt('corn'), 64, [
    [0.108, dir * 7, 93, dir * 0.8, dir * 0.35, 0.32],
    [0.166, dir * 29, 148, dir * 0.5, dir * 0.91, 1.21],
    [0.24, dir * 27, 165, dir * 0.31, dir, 1, 'outQuad'],
    [0.31, dir * 18, 151, dir * 0.42, dir * 1.15, 0.81, 'inQuad'],
    [0.372, dir * 26, 177, dir * 0.59, dir * 0.86, 1.25, 'outQuad'],
    [0.47, dir * 27, 153, dir * 0.84, dir, 1, 'inQuad'],
    [0.61, dir * 43, 40, dir * 1.26, dir, 1, 'inQuad'],
  ]);
  p.toss(p.art.common('sprites/teeth'), 68, [
    [0.135, -dir * 11, 81, dir * 0.72, -dir * 0.38, 0.46],
    [0.23, -dir * 21, 94, dir * 0.51, -dir * 0.96, 1.17],
    [0.282, -dir * 4, 117, dir * 0.57, -dir, 1],
    [0.31, dir * 6, 128, dir * 0.35, -dir * 1.12, 0.53],
    [0.372, dir * 12, 148, dir * 0.41, -dir, 0.73, 'outQuad'],
    [0.47, dir * 9, 133, dir * 0.52, -dir, 0.63],
    [0.61, dir * 20, 26, dir * 0.7, -dir, 0.72],
  ]);
}

/** A rotor draws two real links out of the casualty. The heart snaps back into the leading link. */
export function sausageRebound(p: Spillage) {
  const link = p.art.frame('/arcade/kit-surgery.webp', 512, 256, 256, 256);
  for (const n of [0, 1]) {
    p.toss(link, 50, [
      [0.06 + n * 0.03, 0, p.impact, -0.89, 0.56, 0.4],
      [0.17, 16 - n * 25, 126 - n * 22, -0.56, 1.05, 0.91],
      [0.268, 18 - n * 34, 136 - n * 18, -0.17, 1.12, 0.77],
      [0.34, 8 - n * 7, 139 - n * 12, 1.89, 0.56, 1.09],
      [0.431, 5 - n * 28, 84, 3.5 - n * 5, 0.88, 0.84],
      [0.54, 19 - n * 63, 13, 6.3 - n * 11, 0.81, 0.92, 'inQuad'],
    ]);
  }
  p.toss(p.art.stunt('link'), 69, [
    [0.036, 0, p.impact, 1.57, 0.66, 0.36],
    [0.125, 25, 132, 0.91, 1.1, 0.88],
    [0.21, 41, 162, 0.55, 1, 1, 'outQuad'],
    [0.342, 32, 145, 0.65, 0.82, 1.13, 'inQuad'],
    [0.42, 46, 186, 2.47, 1.13, 0.82, 'outQuad'],
    [0.615, 51, 28, 6.93, 0.83, 0.95, 'inQuad'],
  ]);
  p.toss(p.art.common('carnage/heart'), 60, [
    [0.101, -8, p.impact, 0, 0.46, 0.4],
    [0.195, -34, 93, -0.35, 1.03, 0.91],
    [0.26, -39, 98, -0.7, 0.93, 1.09, 'outQuad'],
    [0.344, -3, 137, 0.7, 0.87, 1.14, 'inQuad'],
    [0.405, -22, 170, -0.28, 1.15, 0.82, 'outQuad'],
    [0.59, -39, 24, -3.3, 0.93, 1.08, 'inQuad'],
  ]);
  p.splat(0.34, 16, 146);
}
