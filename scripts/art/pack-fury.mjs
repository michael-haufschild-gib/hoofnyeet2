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

const source = process.argv[2] ?? 'assets/source-art/arcade';
const dest = 'output/arcade';
await mkdir(dest, { recursive: true });

async function cut(file, rect, cell, diagonal) {
  const { data, info: raw } = await sharp(file)
    .extract(rect)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  unspill(data);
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
      const input = await cut(file, rect, cell, name === 'stunts' && i === 5);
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
