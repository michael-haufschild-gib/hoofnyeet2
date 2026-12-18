/**
 * Cut the keyed masters into regular Pixi cells. Run at the repository root.
 * Output goes to staging so an old public picture cannot be overwritten.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { unspill } from './keyed.mjs';
import sharp from 'sharp';

function keyed(cell, [gap, x1, x2, x3, x4]) {
  return {
    cell,
    quality: 91,
    rows: [
      [gap, x1, x2],
      [1024, x3, x4],
    ],
  };
}

const sheets = {
  encores: keyed(160, [476, 496, 994, 504, 999]),
  'flying-pigs': keyed(192, [478, 507, 1013, 484, 1004]),
  'skill-acts': keyed(192, [502, 541, 981, 490, 1007]),
  bearers: keyed(192, [484, 525, 1008, 488, 991]),
  carried: keyed(192, [478, 514, 1030, 496, 980]),
  springs: keyed(192, [479, 489, 967, 498, 941]),
  sprung: keyed(192, [455, 494, 1010, 476, 980]),
  pals: keyed(192, [488, 525, 1016, 494, 987]),
  pals2: keyed(192, [477, 525, 982, 473, 987]),
  bellows: keyed(192, [485, 530, 975, 493, 947]),
  mugshots: {
    cell: 192,
    quality: 92,
    rows: [
      [470, 495, 976],
      [1024, 490, 969],
    ],
  },
  stunts: {
    cell: 160,
    quality: 91,
    rows: [
      [512, 496, 1016],
      [1024, 530, 915],
    ],
  },
};

const acts = {
  baler: [534, 548, 1103, 514, 958],
  jaws: [517, 519, 1036, 518, 961],
  piano: [555, 517, 1014, 478, 1010],
  'office-goose': [502, 493, 1067, 493, 1116],
  mothership: [485, 644, 1010, 537, 935],
  reaper: [559, 525, 983, 512, 959],
  lobster: [508, 474, 1011, 496, 958],
  turkey: [504, 569, 1099, 480, 1006],
  boar: [490, 521, 1006, 528, 971],
  diva: [444, 552, 1034, 518, 988],
  appendix: [454, 544, 983, 499, 992],
  cuckoo: [479, 534, 1034, 460, 1022],
  sun: [494, 500, 1012, 496, 994],
  'organ-cart': [502, 569, 990, 472, 1033],
  floss: [525, 547, 1020, 587, 1040],
  concession: [499, 536, 1127, 589, 1037],
  frostbite: [461, 566, 979, 587, 977],
  blender: [510, 585, 1110, 559, 1028],
  toaster: [495, 518, 1035, 539, 995],
  shitbeard: [474, 536, 1019, 540, 1001],
  maitre: [496, 526, 965, 529, 862],
  widow: [505, 557, 996, 462, 1002],
  dove: [513, 526, 983, 565, 1074],
  rites: [471, 494, 962, 489, 969],
  blue: [493, 502, 1017, 534, 968],
  rent: [517, 604, 1015, 609, 990],
  sugar: [505, 527, 960, 532, 998],
  claw: [498, 627, 1017, 497, 995],
  postmaster: [504, 498, 1013, 475, 1003],
  ray: [487, 525, 1036, 479, 925],
  exorcyst: [521, 527, 941, 596, 932],
  cod: [537, 598, 885, 525, 925],
  chef: [546, 585, 1011, 615, 962],
  granny: [517, 550, 1040, 527, 999],
  forceps: [507, 564, 987, 417, 962],
  sphincter: [504, 538, 1001, 601, 1008],
  brenda: [507, 562, 994, 544, 993],
};

for (const [name, marks] of Object.entries(acts))
  sheets['acts/' + name] = keyed(288, marks);

const source = process.argv[2] ?? 'assets/source-art/arcade';
const dest = 'output/arcade';
await mkdir(path.join(dest, 'acts'), { recursive: true });

// The concession stand's open jaw shares a short strip with its neighbour.
function popcorn(data, rect, i) {
  for (let y = 0; y < rect.height; y++) {
    const x = (y < 230 ? 552 : 518) - rect.left;
    const row = y * rect.width;
    const lo = i === 0 ? x : 0;
    const hi = i === 0 ? rect.width : x;
    data.fill(0, 4 * (row + lo), 4 * (row + hi));
  }
}

async function cut(file, rect, cell, diagonal, i) {
  const overlap = path.basename(file) === 'concession.png' && i < 2;
  if (overlap) {
    if (i === 1) rect.left -= 28;
    rect.width += 28;
  }
  const { data, info: raw } = await sharp(file)
    .extract(rect)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  unspill(data, path.basename(file) === 'boar.png');
  if (overlap) popcorn(data, rect, i);
  const sprite = sharp(data, { raw });
  // Pack the long sausage on the diagonal to use the full cell resolution.
  const ready = diagonal
    ? sharp(await sprite.rotate(-34, { background: '#0000' }).png().toBuffer())
    : sprite;
  return ready
    .trim({ threshold: 6 })
    .resize({
      width: cell - 12,
      height: cell - 12,
      fit: 'contain',
      background: '#0000',
    })
    .png()
    .toBuffer();
}

async function pack(name, { cell, rows, quality }) {
  const file = path.join(source, name + '.png');
  const { width, height } = await sharp(file).metadata();
  const tiles = [];
  let top = 0;
  for (const [y, ...columns] of rows) {
    let left = 0;
    for (const x of [...columns, width]) {
      const rect = { left, top, width: x - left, height: y - top };
      const i = tiles.length;
      const input = await cut(
        file,
        rect,
        cell,
        name === 'stunts' && i === 5,
        i,
      );
      tiles.push({
        input,
        left: (i % 3) * cell + 6,
        top: Math.floor(i / 3) * cell + 6,
      });
      left = x;
    }
    top = y;
  }
  if (top !== height) throw new Error('Missing rows in ' + name);
  const create = {
    width: cell * 3,
    height: cell * rows.length,
    channels: 4,
    background: '#0000',
  };
  await sharp({ create })
    .composite(tiles)
    .webp({ quality, alphaQuality: 100, effort: 6, smartSubsample: true })
    .toFile(path.join(dest, name + '.webp'));
}

for (const [name, sheet] of Object.entries(sheets)) await pack(name, sheet);
