/**
 * Cut the keyed masters into regular Pixi cells. Run at the repository root.
 * Output goes to staging so an old public picture cannot be overwritten.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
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

/** Green spill on the antialiased rim comes out before resizing. */
function unspill(data) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    const green = g - Math.max(r, b);
    if (green < 20) continue;
    if (green >= 204) {
      data.fill(0, i, i + 4);
      continue;
    }
    const opacity = (229 - green) / 229;
    const clean = (g - 249 * (1 - opacity)) / opacity;
    data[i] = Math.min(255, Math.round(r / opacity));
    data[i + 1] = Math.max(
      0,
      Math.min(Math.max(data[i], Math.round(b / opacity)), Math.round(clean)),
    );
    data[i + 2] = Math.min(255, Math.round(b / opacity));
    data[i + 3] = Math.round(255 * opacity);
  }
}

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
