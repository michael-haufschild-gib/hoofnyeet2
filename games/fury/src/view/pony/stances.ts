import type { PonyFace } from '../../rigs/pony';

function pose(
  face: PonyFace,
  trunk: readonly [shift: number, drop: number, tip: number],
  expression: readonly [nod: number, chin: number, tail: number],
  legs: readonly [
    farFront: number,
    nearFront: number,
    farHind: number,
    nearHind: number,
  ],
) {
  return { face, channels: [...trunk, ...expression, ...legs] };
}

// Distances and turns from setup, in the right-facing rig's own axes.
// The long lines run from the loaded hip through the nose, never through a scale key.
const POSES = {
  sniff: pose(
    'purse',
    [6, 1, 0.09],
    [0.31, 2, -0.45],
    [-0.08, 0.56, -0.16, 0.16],
  ),
  cock: pose(
    'smirk',
    [-5, -1, -0.06],
    [-0.19, -4, 0.22],
    [0.11, -0.82, 0.26, -0.2],
  ),
  gloat: pose(
    'grin',
    [7, -6, -0.18],
    [-0.16, -4, 0.61],
    [-0.46, -1.16, 0.25, 0.09],
  ),
  peer: pose(
    'aghast',
    [11, -2, 0.17],
    [-0.59, -8, 0.83],
    [-0.24, 0.19, 0.59, -0.48],
  ),
  smooch: pose(
    'smitten',
    [8, -9, -0.29],
    [0.1, -5, 0.6],
    [0.27, -1.44, -0.38, 0.25],
  ),
  wink: pose(
    'wink',
    [-2, -7, -0.18],
    [-0.13, -2, -0.53],
    [-0.45, 0.66, 0.09, 0.27],
  ),
  cool: pose(
    'shades',
    [-6, -1, -0.06],
    [0.08, 3, 0.38],
    [-0.26, 0.29, 0.16, -0.35],
  ),
  giggle: pose(
    'cackle',
    [-8, -14, -0.48],
    [-0.31, -5, 0.46],
    [0.55, -1.23, 0.71, -0.13],
  ),
  warn: pose(
    'feral',
    [5, 0, 0.23],
    [0.22, 7, -0.27],
    [-0.72, 0.28, 0.17, -0.58],
  ),
  tuck: pose(
    'strain',
    [-2, 12, 0.09],
    [0.54, 10, -0.71],
    [-0.84, 0.96, -0.91, 1.16],
  ),
  brace: pose(
    'strain',
    [-11, 4, -0.14],
    [0.43, 6, -0.07],
    [0.87, -0.76, 0.72, -0.68],
  ),
  duck: pose('wail', [3, 14, 0.2], [0.42, 11, 0.63], [-1.04, 1.2, -0.99, 1.32]),
  shrink: pose(
    'aghast',
    [-14, 6, -0.1],
    [0.18, 4, -0.67],
    [-0.78, 0.67, 1.06, -0.78],
  ),
  listen: pose(
    'smirk',
    [-7, -7, -0.29],
    [0.43, 2, 0.37],
    [-0.08, -1.57, -0.18, 0.34],
  ),
  point: pose(
    'trumpet',
    [13, -16, -0.41],
    [-0.32, -5, 0.69],
    [0.7, -1.18, 0.95, -0.11],
  ),
  hoist: pose(
    'strain',
    [-13, -24, -0.71],
    [0.04, -6, 0.44],
    [-1.17, 0.3, 0.72, 0.86],
  ),
  wrench: pose(
    'feral',
    [-9, -17, -0.61],
    [0.81, 6, -0.66],
    [0.85, -0.97, 0.66, -0.39],
  ),
  hurl: pose(
    'roar',
    [16, -23, -0.47],
    [-0.52, -6, 1.17],
    [-1.79, -0.77, 0.56, 1.08],
  ),
  spit: pose(
    'trumpet',
    [18, -9, 0.19],
    [-0.32, 3, 0.89],
    [-0.62, -0.32, 0.9, 1.22],
  ),
  shriek: pose(
    'roar',
    [-12, -24, -0.7],
    [-0.47, -8, 1.17],
    [-1.33, -0.54, 0.64, 1.17],
  ),
  bite: pose(
    'feral',
    [18, 2, 0.32],
    [0.49, 8, 0.98],
    [-0.84, -0.32, 0.7, 1.12],
  ),
  squeak: pose(
    'purse',
    [-7, -12, -0.35],
    [-0.26, -7, -0.46],
    [-0.99, -0.46, 0.5, 0.31],
  ),
  gulp: pose(
    'bubble',
    [-15, -19, -0.53],
    [-0.46, -7, 0.41],
    [0.61, -1.31, 1.03, 0.26],
  ),
  slap: pose(
    'grin',
    [14, -7, 0.14],
    [0.27, 5, -0.78],
    [-0.17, -1.74, 1.19, -0.57],
  ),
  stamp: pose(
    'strain',
    [12, 5, 0.29],
    [0.49, 9, 0.96],
    [-0.95, -0.56, -0.82, 1.14],
  ),
  gavel: pose(
    'feral',
    [9, 0, 0.34],
    [-0.17, 5, -0.82],
    [-0.88, -0.24, 0.56, 1.6],
  ),
  lean: pose(
    'strain',
    [10, 1, 0.09],
    [0.23, 7, -0.41],
    [-0.4, 0.31, 0.22, -1.18],
  ),
  buck: pose(
    'grin',
    [-14, -16, 0.32],
    [-0.72, -5, 1.12],
    [-0.4, 0.32, 0.89, 1.42],
  ),
  punt: pose(
    'cackle',
    [-15, -22, 0.58],
    [-0.83, -6, 0.92],
    [-0.7, -0.29, 1.24, 1.73],
  ),
  jolt: pose(
    'aghast',
    [-9, -21, 0.17],
    [-0.71, -7, 0.72],
    [-0.69, 1.15, 0.75, -1.16],
  ),
  hang: pose(
    'strain',
    [3, -39, -0.24],
    [0.59, 6, -0.84],
    [-1.53, 1.13, 0.85, -1.33],
  ),
  fling: pose(
    'roar',
    [-2, -36, 0.06],
    [-0.46, -8, 1.03],
    [-1.04, -1.76, 1.1, 1.82],
  ),
  pop: pose(
    'bubble',
    [4, -28, -0.43],
    [0.71, -2, 0.72],
    [-1.43, 0.91, 1.17, 0.61],
  ),
  reel: pose(
    'spiral',
    [-15, -15, -0.28],
    [0.65, 7, 0.93],
    [-1.22, 0.39, 0.68, -0.42],
  ),
  ash: pose(
    'singed',
    [3, -3, 0.08],
    [0.16, 7, -0.43],
    [0.2, -0.32, 0.22, -0.39],
  ),
  belch: pose(
    'roar',
    [-9, -43, -0.18],
    [-0.69, -7, 1.23],
    [-1.54, -1.01, 1.37, 0.43],
  ),
  blast: pose(
    'skull',
    [-4, -32, 0.08],
    [-0.74, -8, 1.11],
    [-1.79, -0.83, 1.72, 0.8],
  ),
  hitch: pose(
    'strain',
    [-12, -15, -0.44],
    [0.02, -4, 0.65],
    [0.52, -0.63, 0.67, 0.21],
  ),
  haul: pose(
    'feral',
    [10, -22, -0.64],
    [0.45, 2, -0.73],
    [-1.63, 0.03, 0.24, 0.97],
  ),
  snap: pose(
    'cackle',
    [15, -19, -0.37],
    [-0.22, -6, 1.05],
    [1.24, -0.34, 1.12, 0.45],
  ),
  rattle: pose(
    'shades',
    [-9, 5, 0.16],
    [-0.22, -6, 0.47],
    [-0.61, 0.75, -0.42, 0.61],
  ),
  whip: pose(
    'grin',
    [-11, -18, -0.57],
    [0.29, -3, 0.8],
    [-1.21, -0.15, 0.61, 0.37],
  ),
};

type Part = keyof typeof POSES;

function combine(body: Part, expression: Part, feet: Part) {
  const mood = POSES[expression];
  return {
    face: mood.face,
    channels: [
      ...POSES[body].channels.slice(0, 3),
      ...mood.channels.slice(3, 6),
      ...POSES[feet].channels.slice(6),
    ],
  };
}

/** Distinct finish silhouettes from the same joint vocabulary as the pickup poses. */
export const PONY_STANCES = {
  ...POSES,
  baptise: combine('stamp', 'squeak', 'gavel'),
  snapShut: combine('bite', 'reel', 'stamp'),
  scold: combine('stamp', 'warn', 'slap'),
  clap: combine('gavel', 'cool', 'stamp'),
  impale: combine('buck', 'shriek', 'gavel'),
  strip: combine('whip', 'wink', 'hurl'),
  parry: combine('point', 'slap', 'slap'),
  roast: combine('hurl', 'giggle', 'fling'),
  crash: combine('stamp', 'shrink', 'duck'),
  rodeo: combine('hang', 'giggle', 'buck'),
  pedal: combine('pop', 'reel', 'jolt'),
  reject: combine('blast', 'cool', 'fling'),
  eject: combine('hang', 'shriek', 'pop'),
  launch: combine('hurl', 'spit', 'fling'),
  auction: combine('slap', 'giggle', 'point'),
  twist: combine('gulp', 'smooch', 'pop'),
  wrap: combine('shrink', 'reel', 'duck'),
  gulpDown: combine('gulp', 'peer', 'jolt'),
  recital: combine('point', 'spit', 'shriek'),
  soprano: combine('hoist', 'shriek', 'point'),
  fountain: combine('blast', 'peer', 'jolt'),
  scream: combine('shriek', 'duck', 'fling'),
  bowl: combine('buck', 'wink', 'punt'),
  fire: combine('punt', 'cool', 'buck'),
  orbit: combine('fling', 'reel', 'blast'),
  bat: combine('punt', 'buck', 'buck'),
  scan: combine('hang', 'blast', 'fling'),
  fumes: combine('blast', 'ash', 'point'),
  detonate: combine('hang', 'cool', 'blast'),
  plunge: combine('jolt', 'gulp', 'wrench'),
  putt: combine('jolt', 'squeak', 'hurl'),
  hatch: combine('duck', 'blast', 'pop'),
};
