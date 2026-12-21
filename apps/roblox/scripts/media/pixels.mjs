import { repo, local, digest } from '../sources.mjs';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
const root = join(repo, 'public');
const sharp = local('sharp');
/** Resolve a public artwork or music URL against the checkout, with no parent traversal. */
export const pathOf = (path) => {
  const ordinary = resolve(root, '.' + path);
  assert.ok(
    ordinary.startsWith(root + '/') && !path.includes('..'),
    'invalid origin',
  );
  return ordinary;
};
async function picture(item, side) {
  const bytes = readFileSync(pathOf(item.path));
  const pipeline = sharp(bytes);
  const meta = await pipeline.metadata();
  const rect = item.rect || [0, 0, meta.width, meta.height];
  const [left, top, width, height] = rect;
  assert.ok(
    left >= 0 &&
      top >= 0 &&
      left + width <= meta.width &&
      top + height <= meta.height,
    'bounds ' + item.path,
  );
  const { data, info } = await pipeline
    .extract({ left, top, width, height })
    .resize({ width: side, height: side, fit: 'inside' })
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4);
  return { data, w: info.width, h: info.height, rect, digest: digest(bytes) };
}

/** Pack bounded RGBA cells with duplicate-free keys and optional reflected images. */
export async function pack(items, side, cols, reverse) {
  const pitch = reverse ? 2 * side : side;
  const width = pitch * cols,
    height = side * Math.ceil(items.length / cols);
  const cells = [],
    pixels = Buffer.alloc(width * height * 4);
  for (const [i, item] of items.entries()) {
    const source = await picture(item, side);
    const y = Math.floor(i / cols) * side,
      x = (i % cols) * pitch;
    cells.push(blit({ pixels, width, x, y, item, source, mirror: false }));
    if (reverse)
      cells.push(
        blit({ pixels, width, x: x + side, y, item, source, mirror: true }),
      );
  }
  const page = { cells, width, height, pixels };
  return items.length === 1 && !reverse ? trim(page) : page;
}

function blit({ pixels, width, x, y, item, source, mirror }) {
  const { w, h, data } = source;
  for (let row = 0; row < h; row++) {
    const at = ((row + y) * width + x) * 4;
    if (!mirror) data.copy(pixels, at, row * w * 4, (row + 1) * w * 4);
    else reflect(pixels, at, data, w, row);
  }
  return {
    key: (mirror ? '~' : '') + item.id,
    path: item.path,
    digest: source.digest,
    source: source.rect,
    face: (item.face ?? 0) * (mirror ? -1 : 1),
    x,
    y,
    w,
    h,
    pivot: item.pivot ?? [0.5, 0.5],
  };
}
function reflect(pixels, at, data, w, row) {
  for (let k = 0; k < w; k++)
    pixels.writeUInt32LE(
      data.readUInt32LE((row * w + w - 1 - k) * 4),
      at + k * 4,
    );
}
function trim({ cells, width, pixels }) {
  const { w, h } = cells[0];
  const compact = Buffer.alloc(w * h * 4);
  for (let j = 0; j < h; j++)
    pixels.copy(compact, j * w * 4, j * width * 4, j * width * 4 + w * 4);
  return { cells, width: w, height: h, pixels: compact };
}
