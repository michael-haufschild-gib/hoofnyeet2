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
  earful: ['hardware', 2, { 7: 1 }],
  injunction: ['hardware', 2, { 0: 0 }],
  peanuts: ['redcoat', 1, { 8: 0 }],
  tender: ['pickle-brain', 1, { 0: 0 }],
  soak: ['fishwife', 1, { 0: 0 }],
  concerto: ['pit', 2, { 0: 0 }],
  encore: ['pit', 2, { 0: 1 }],
  linings: ['bowels', 3, { 0: 0 }],
  seasick: ['bowels', 3, { 5: 1, 9: 2 }],
  chew: ['tick', 2, { 0: 1 }],
  cranky: ['tick', 2, { 1: 0 }],
  buzzed: ['scrubs', 1, { 0: 0 }],
  geriatric: ['strike-zone', 3, { 0: 0, 4: 1, 8: 2 }],
  wound: ['follicles', 2, { 9: 0 }],
  found: ['follicles', 2, { 0: 1 }],
  pant: ['swollen', 2, { 0: 0, 4: 1 }],
  debt: ['outsoles', 2, { 7: 0 }],
  stuffing: ['outsoles', 2, { 3: 1 }],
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
  // Three original pieces leave the first slot for the ventricle.
  if (name === 'pant' && row === 0)
    return Math.min(3, 1 + Math.floor(center * cols));
  return Math.floor(center * cols);
}

function parts(name, data, width, height, cols, rows) {
  const labels = new Int32Array(width * height);
  const info = Array.from({ length: cols * rows }, () => bounds(width, height));
  const queue = new Int32Array(width * height);
  const sheet = { data, width, height, labels, queue };
  const border = name === 'inserts/outsoles' ? height * 0.98 : height;
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] || data[start * 4 + 3] < 64) continue;
    const { x, right, y, bottom, n } = flood(start, sheet);
    if (n < 75 || bottom - y > border) continue;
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

function tile(
  { name, data, width, cols, height, rows, labels, info },
  id,
  cell,
) {
  const { x, right, y, bottom, n } = info[id];
  if (
    n < 500 ||
    right - x > (width / cols) * 1.45 ||
    bottom - y > (height / rows) * 1.45
  )
    throw new Error(
      'Bad silhouette in ' +
        name +
        ' cell ' +
        id +
        ' ' +
        JSON.stringify(info[id]),
    );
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
  return { name, data, width, height, cols, rows, ...sheet };
}

async function pack(name) {
  const [cols, rows, cell] = dimensions(name);
  const sheet = await readSheet(name, cols, rows);
  const [part, across, replacements] = Object.hasOwn(inserts, name)
    ? inserts[name]
    : [null, 0, {}];
  const extra = part ? await readSheet('inserts/' + part, across, 1) : null;
  const tiles = [];
  for (const id of sheet.info.keys()) {
    const sourceIndex = replacements[id];
    const input =
      extra && sourceIndex !== undefined
        ? await tile(extra, sourceIndex, cell)
        : await tile(sheet, id, cell);
    tiles.push({
      input,
      left: (id % cols) * cell + 4,
      top: Math.floor(id / cols) * cell + 4,
    });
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
    .toFile(pathFor(name));
  console.log(name, cell, result.size);
}

function dimensions(name) {
  if (name === 'fallout') return [2, 2, 472];
  if (name === 'reactions') return [3, 2, 192];
  return [4, 3, 144];
}

function pathFor(name) {
  if (name === 'reactions') return 'output/arcade/reactions.webp';
  return output + '/' + name + '.webp';
}

await mkdir(output, { recursive: true });
const list = process.argv.slice(2);
if (!list.length)
  for (const file of await readdir(source))
    if (file.endsWith('.png')) list.push(file.slice(0, -4));
for (const name of list) await pack(name);
