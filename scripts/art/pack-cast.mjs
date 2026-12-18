/**
 * Pack cutout puppets for Fury. e.g. node scripts/art/pack-cast.mjs tongues
 * Connected pieces can cross nominal grid boundaries. Assign each silhouette
 * to the nearest cell centre, then lift the complete figure with a clear rim.
 */
import { mkdir, readdir } from 'node:fs/promises';
import sharp from 'sharp';
import { unspill } from './keyed.mjs';

const source = 'assets/source-art/arcade/cast';
const output = 'output/arcade/cast';

// A clean hinge replaces the baked-in rigid part, keeping every other pose.
const inserts = {
  earful: [7, 'hardware', 2, 1],
  injunction: [0, 'hardware', 2, 0],
  peanuts: [8, 'redcoat', 1, 0],
  tender: [0, 'pickle-brain', 1, 0],
  soak: [0, 'fishwife', 1, 0],
};

function bounds(width, height) {
  return { x: width, right: 0, y: height, bottom: 0, n: 0 };
}

function expand(box, x, y) {
  box.x = Math.min(box.x, x);
  box.y = Math.min(box.y, y);
  box.right = Math.max(box.right, x);
  box.bottom = Math.max(box.bottom, y);
}

/** A solid seed, with more tolerance for partially covered edge pixels. */
function flood(start, { data, width, height, labels, queue }) {
  const box = bounds(width, height);
  const offer = (p) => {
    if (labels[p] !== 0 || data[p * 4 + 3] < 36) return;
    labels[p] = -1;
    queue[box.n++] = p;
  };
  offer(start);
  for (let i = 0; i < box.n; i++) {
    const p = queue[i];
    const x = p % width;
    expand(box, x, Math.floor(p / width));
    if (x > 0) offer(p - 1);
    if (x + 1 < width) offer(p + 1);
    offer(p - width);
    offer(p + width);
  }
  return box;
}

function column(name, row, center, cols) {
  // The spray of tears belongs to the head even as it crosses into the leg's cell.
  if (name === 'nuts' && row === 2 && center > 0.715) return 3;
  return Math.floor(center * cols);
}

function parts(name, data, width, height, cols, rows) {
  const labels = new Int32Array(width * height);
  const info = Array.from({ length: cols * rows }, () => bounds(width, height));
  const queue = new Int32Array(width * height);
  const sheet = { data, width, height, labels, queue };
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] || data[start * 4 + 3] < 64) continue;
    const { x, right, y, bottom, n } = flood(start, sheet);
    if (n < 75) continue;
    const row = Math.floor(((y + bottom) * 0.5 * rows) / height);
    const center = ((x + right) * 0.5) / width;
    const key = column(name, row, center, cols) + row * cols;
    const box = info[key];
    expand(box, x, y);
    expand(box, right, bottom);
    box.n += n;
    for (let t = 0; t < n; t++) labels[queue[t]] = key + 1;
  }
  return { labels, info };
}

function tile(data, width, { labels, info }, id, cell) {
  const { x, right, y, bottom } = info[id];
  const raw = { width: right - x + 1, height: bottom - y + 1, channels: 4 };
  const shot = Buffer.alloc(raw.width * raw.height * 4);
  let t = 0;
  for (let j = y; j <= bottom; j++)
    for (let i = x; i <= right; i++, t += 4) {
      const p = j * width + i;
      if (labels[p] === id + 1) data.copy(shot, t, p * 4, p * 4 + 4);
    }
  return sharp(shot, { raw })
    .resize({
      width: cell - 8,
      height: cell - 8,
      fit: 'contain',
      background: '#0000',
    })
    .png()
    .toBuffer();
}

async function readSheet(name, cols, rows) {
  const {
    data,
    info: { width, height },
  } = await sharp(source + '/' + name + '.png')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  unspill(data);
  const sheet = parts(name, data, width, height, cols, rows);
  return { data, width, height, sheet };
}

async function pack(name) {
  const [cols, rows, cell] = name === 'fallout' ? [2, 2, 472] : [4, 3, 144];
  const { data, width, height, sheet } = await readSheet(name, cols, rows);
  const tiles = [];
  for (const [id, box] of sheet.info.entries()) {
    const { x, right, y, bottom, n } = box;
    if (
      n < 500 ||
      right - x > (width / cols) * 1.45 ||
      bottom - y > (height / rows) * 1.45
    )
      throw new Error(
        'Bad silhouette in ' + name + ' cell ' + id + ' ' + JSON.stringify(box),
      );
    const input = await tile(data, width, sheet, id, cell);
    tiles.push({
      input,
      left: (id % cols) * cell + 4,
      top: Math.floor(id / cols) * cell + 4,
    });
  }
  if (Object.hasOwn(inserts, name)) {
    const [replace, part, across, index] = inserts[name];
    const extra = await readSheet('inserts/' + part, across, 1);
    tiles[replace].input = await tile(
      extra.data,
      extra.width,
      extra.sheet,
      index,
      cell,
    );
  }
  const create = {
    width: cell * cols,
    height: cell * rows,
    channels: 4,
    background: '#0000',
  };
  const result = await sharp({ create })
    .composite(tiles)
    .webp({ quality: 91, alphaQuality: 100, effort: 4, smartSubsample: true })
    .toFile(output + '/' + name + '.webp');
  console.log(name, cell, result.size);
}

await mkdir(output, { recursive: true });
const list = process.argv.slice(2);
if (!list.length)
  for (const file of await readdir(source))
    if (file.endsWith('.png')) list.push(file.slice(0, -4));
for (const name of list) await pack(name);
