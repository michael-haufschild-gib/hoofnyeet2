/** Source coordinates refer to the full 1536 × 1024 paintings. */
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { midwayPage } from '../../../games/fury/src/view/scenery/midway/pages.ts';

const source = 'assets/source-art/arcade';
const output = 'output/arcade';
const clear = '#00000000';

/** Preserve anti-aliased edges on cropped silhouettes and openings. */
export async function crop(file, rect, path) {
  const [left, top, width, height] = rect;
  const part = sharp(file).extract({ left, top, width, height }).ensureAlpha();
  if (path) {
    const shape = path.startsWith('<') ? path : '<path d="' + path + '"/>';
    const box = [left, top, width, height].join(' ');
    const mask = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${width}" height="${height}">${shape}</svg>`,
    );
    part.composite([{ input: mask, blend: 'dest-in' }]);
  }
  const { data, info } = await part.raw().toBuffer({ resolveWithObject: true });
  return sharp(data, { raw: info });
}

/** The packer and the stage share one cutting table, down to the sampling gutters. */
export class MidwayPress {
  constructor(level) {
    this.print = midwayPage(level);
    this.name = 'place-' + level;
    this.picture = source + '/places/' + this.name + '.png';
    this.bare = source + '/scenery/empty-' + level + '.png';
    this.pieces = new Map();
  }

  async put(key, image) {
    const slot = this.print.frames.get(key);
    if (!slot || this.pieces.has(key))
      throw new Error(this.name + ' unexpected double or unknown ' + key);
    const input = await image
      .resize(slot.w, slot.h, { fit: 'fill' })
      .png()
      .toBuffer();
    this.pieces.set(key, { input, left: slot.x, top: slot.y });
  }

  async detail(key, rect, path) {
    await this.put(key, await crop(this.picture, rect, path));
  }

  async cast(key, page, col, row, cell = 144) {
    const from = cell === 144 ? 'cast/' : '';
    const part = await crop('public/arcade/' + from + page + '.webp', [
      cell * col,
      cell * row,
      cell,
      cell,
    ]);
    await this.put(
      key,
      part
        .modulate({ saturation: 0.75 })
        .linear([0.85, 0.84, 0.79, 1], [17, 17, 18, 0]),
    );
  }

  /** Match the original venue resolution and payload ceiling. */
  async plate(image = sharp(this.bare)) {
    const root = output + '/places';
    await mkdir(root, { recursive: true });
    for (const quality of [82, 79, 76, 73, 70]) {
      const bytes = await image
        .clone()
        .removeAlpha()
        .resize(1368, 912, { fit: 'fill' })
        .webp({ quality, effort: 5, smartSubsample: true })
        .toBuffer();
      if (bytes.length < 224 * 1024)
        return writeFile(root + '/' + this.name + '.webp', bytes);
    }
    throw new Error(this.name + ' failed the venue payload ceiling');
  }

  async finish() {
    const { width, height, frames } = this.print;
    for (const name of frames.keys())
      if (!this.pieces.has(name))
        throw new Error(this.name + ' missing ' + name);
    const dir = output + '/scenery';
    await mkdir(dir, { recursive: true });
    const create = { width, height, channels: 4, background: clear };
    await sharp({ create })
      .composite([...this.pieces.values()])
      .webp({ quality: 91, alphaQuality: 100, effort: 5, smartSubsample: true })
      .toFile(dir + '/' + this.name + '.webp');
  }
}
