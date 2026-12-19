import { frontWheel } from './bearing.mjs';
import { MidwayPress } from './studio.mjs';

const p = new MidwayPress(31);
await p.plate();
const cut = (path) =>
  '<path transform="translate(725 310) scale(.5)" d="' + path + '"/>';
const drum = [881, 472, 69, 0, -4, 83];

function paddle(u, v, r) {
  if (r < 0.235) return [-0.139, -0.227];
  const angle = Math.atan2(u, -v);
  if (r >= 0.768) {
    const z = angle - (Math.round((angle * 8) / Math.PI) * Math.PI) / 8;
    return [0.98 * r * Math.sin(z), -0.986 * r * Math.cos(z)];
  }
  const z = angle - (Math.round((angle * 3) / Math.PI) * Math.PI) / 3;
  const x = r * Math.sin(z);
  if (Math.abs(x) > 0.135 && r > 0.238) return;
  return [x - 0.017, -r * Math.cos(z)];
}

function egg(u, v) {
  const x = u / (0.945 + 0.135 * v);
  if (x * x + v * v > 1) return;
  return [x * (0.91 + 0.07 * v), v < 0.08 ? v : 0.08 - (v - 0.08) * 0.28];
}

function whiteWater(u, v) {
  if (v < 0.55 - 0.33 * u - 0.72 * u * u && !(u > 0.66 && v > -0.59)) return;
  return [u, v];
}

await p.put(
  'paddle',
  await frontWheel(p.picture, 356, [1066, 502, 50, 0, 1, 94], paddle),
);
await p.detail(
  'pipe',
  [1039, 384, 122, 173],
  cut(
    'M739 182 L755 172 L794 173 L820 191 L829 231 L835 314 Q838 406 760 406 L742 406 L725 430 L711 431 Q673 449 663 399 Q649 333 708 334 L736 346 L755 351 Q790 355 790 319 L790 230 Q784 197 764 217 L744 214Z',
  ),
);
await p.put(
  'egg',
  await frontWheel(p.picture, 226, [881, 480, 38, 0, -5, 52], egg),
);
await p.put('suds', await frontWheel(p.picture, 324, drum, whiteWater));
await p.put(
  'crest',
  await frontWheel(p.picture, 206, drum, (x, y, r) => {
    if (x > 0.63 && y > -0.68 && r > 0.82) return [x, y];
  }),
);
await p.detail(
  'glint',
  [822, 402, 42, 53],
  cut('M199 276 Q217 214 262 197 L255 213 Q231 235 205 281Z'),
);
await p.detail(
  'spray',
  [907, 405, 42, 63],
  cut('M389 248 L421 206 L442 244 L414 256 L400 295 L399 268 L388 278Z'),
);
await p.detail(
  'wet',
  [922, 429, 16, 18],
  '<ellipse cx="929" cy="436" rx="4" ry="6"/>',
);
await p.detail(
  'stream',
  [1327, 468, 24, 54],
  'M1330 469 L1336 474 L1343 468 L1349 477 L1345 513 L1341 499 L1339 521 L1335 487 L1331 519 Z',
);
await p.cast('hand', 'puff', 0, 0);
await p.cast('foam', 'suds', 2, 2);
await p.finish();
