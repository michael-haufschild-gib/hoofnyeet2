/** Six separately animated parts of the Evil Eye, packed at their on-screen sizes. */
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { cut, readSheet } from './cast-cells.mjs';

const frames = [
  [0, 0, 520, 284],
  [528, 0, 192, 192],
  [0, 288, 348, 124],
  [352, 288, 124, 124],
  [536, 196, 184, 184],
  [476, 292, 56, 96],
];
const background = '#0000';
const sheet = await readSheet('inserts/afterimage', 3, 2);
const parts = [];
for (const [id, [x, y, w, h]] of frames.entries()) {
  const input = await cut(sheet, id)
    .resize(w - 8, h - 8, { fit: 'contain', background })
    .png()
    .toBuffer();
  parts.push({ input, left: x + 4, top: y + 4 });
}

await mkdir('output/arcade/cast', { recursive: true });
const create = { width: 724, height: 416, channels: 4, background };
await sharp({ create })
  .composite(parts)
  .webp({ quality: 91, alphaQuality: 100, smartSubsample: true, effort: 5 })
  .toFile('output/arcade/cast/evil-eye.webp');
