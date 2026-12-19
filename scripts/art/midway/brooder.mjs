import { frontWheel } from './bearing.mjs';
import { crop, MidwayPress } from './studio.mjs';

const p = new MidwayPress(29);
await p.plate();
const belt = '<g transform="translate(359 403) scale(0.5)">';
const shape = (d) => belt + '<path d="' + d + '"/></g>';
const shell = await crop(
  p.picture,
  [834, 486, 87, 74],
  shape(
    'M952 304 C948 239 985 163 1041 170 C1086 177 1116 218 1121 267 L1101 270 L1037 285 L987 296 Z',
  ),
);
const reference = await shell.png().toBuffer();
await p.put('pink', shell);
// Reuse the unoccluded shell's highlights and speckles in the rail's three distant colorways.
for (const [name, gain, bias] of [
  ['blue', [0.68, 1.14, 1.12, 1], [0, 24, 11, 0]],
  ['cream', [0.94, 1.08, 0.74, 1], [21, 21, 11, 0]],
  ['amber', [1.06, 0.93, 0.42, 1], [10, 13, 26, 0]],
])
  await p.put(name, (await crop(reference, [0, 0, 87, 74])).linear(gain, bias));
await p.detail(
  'rail',
  [370, 525, 582, 131],
  shape(
    'M35 472 L1111 268 Q1128 271 1164 269 L1164 406 L1110 431 Q1080 452 1064 388 L904 406 L626 444 L320 470 L34 496Z',
  ),
);
await p.put(
  'idler',
  await frontWheel(
    p.picture,
    52,
    [824.7, 616, 12.3, -0.7, -1.2, 13.4],
    (u, v) => [u, Math.abs(v)],
  ),
);
await p.detail(
  'shaft',
  [815, 607, 20, 20],
  '<ellipse cx="824" cy="616" rx="2.8" ry="4"/>',
);
await p.detail(
  'station',
  [932, 416, 186, 224],
  shape(
    'M1150 307 Q1148 264 1161 229 L1177 229 L1184 204 L1198 200 L1195 160 L1187 158 Q1255 0 1370 38 Q1472 65 1499 208 Q1536 324 1466 410 L1457 469 L1138 466 L1141 412 L1180 400 Q1158 370 1150 307Z',
  ),
);
await p.detail(
  'front',
  [925, 508, 200, 136],
  shape(
    'M1150 310 Q1150 261 1163 230 L1178 263 L1192 257 L1204 297 L1225 320 L1246 311 L1255 349 L1283 360 L1306 383 L1344 362 L1366 311 L1395 290 L1440 310 L1476 242 L1499 211 Q1533 319 1466 408 L1464 473 L1140 473 L1136 405 L1174 403 Q1158 373 1150 310Z',
  ),
);
await p.detail(
  'orb',
  [967, 490, 90, 90],
  '<circle cx="1012" cy="535" r="37"/>',
);
await p.detail(
  'spot',
  [1000, 498, 29, 29],
  '<ellipse cx="1015" cy="512" rx="10" ry="6"/>',
);
const cap = await crop(
  p.picture,
  [950, 416, 160, 106],
  '<path transform="translate(936 398) scale(.25)" d="M65 333 Q136 138 303 85 C464 44 643 184 684 452 L675 466 L628 488 L578 407 L550 420 L508 374 L489 382 L446 335 L439 298 L387 246 L343 264 L260 188 L166 263 L136 220 L80 331Z"/>',
);
await p.put('helmet', cap.linear([0.94, 1.08, 0.74, 1], [21, 21, 11, 0]));
await p.cast('eyes', 'soak', 2, 1);
await p.put(
  'kiss',
  await crop('public/arcade/cast/puff.webp', [146, 215, 52, 52]),
);
await p.cast('burst', 'lunch', 3, 0);
await p.finish();
