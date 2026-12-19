import sharp from 'sharp';
import { unspill } from './keyed.mjs';

const source = 'assets/source-art/arcade/cast';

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

/** Only connected pixels belonging to this piece, before placement on the atlas. */
export function cut(
  { name, data, width, cols, height, rows, labels, info },
  id,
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
  return sharp(shot, { raw });
}

/** A centred piece with a four pixel border on the atlas. */
export function tile(sheet, id, cell) {
  if (sheet.name === 'spacing' && id === 7) {
    // A clear rim keeps the swivelling eyes apart from their neighbours.
    const size = cell - 18;
    return sharp('public/art/sprites/eyeball-up.webp')
      .resize(size, size, { fit: 'contain', background: '#0000' })
      .extend({ top: 5, left: 5, right: 5, bottom: 5, background: '#0000' })
      .png()
      .toBuffer();
  }
  return cut(sheet, id)
    .resize({
      width: cell - 8,
      height: cell - 8,
      fit: 'contain',
      background: '#0000',
    })
    .png()
    .toBuffer();
}

/** Key the full sheet once, including parts whose tips extend into adjacent cells. */
export async function readSheet(name, cols, rows) {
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
